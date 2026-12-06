using Npgsql;

sealed record Identity(Guid InstallationId, string Market, string WorldCode, int WorldNumber,
    long? PlayerId, string Username, string Version, bool Paused);
sealed record Diagnostic(Guid Id, string Kind, DateTime ExpiresAt);
sealed record Registration(Guid ClientId, List<Diagnostic> Commands);
sealed record ClientRow(Guid Id, string Market, string World, int WorldNumber, string Username,
    string Version, bool Paused, DateTime LastSeen, string? Error);
sealed record CommandRow(Guid Id, Guid ClientId, string Status, DateTime CreatedAt, DateTime ExpiresAt,
    DateTime? AcknowledgedAt, DateTime? FinishedAt, string? Detail);

sealed class Store(NpgsqlDataSource data)
{
    public async Task Initialize()
    {
        await using var sql = data.CreateCommand(await File.ReadAllTextAsync(Path.Combine(AppContext.BaseDirectory, "schema.sql")));
        await sql.ExecuteNonQueryAsync();
    }

    public async Task<Guid> Register(Identity identity, CancellationToken ct)
    {
        await using var connection = await data.OpenConnectionAsync(ct);
        await using var transaction = await connection.BeginTransactionAsync(ct);

        // Updating the world row serializes identity reconciliation within that world.
        await using var world = new NpgsqlCommand("""
            INSERT INTO worlds (market, code, number) VALUES ($1, $2, $3)
            ON CONFLICT (code) DO UPDATE SET code = EXCLUDED.code RETURNING id
            """, connection, transaction);
        Add(world, identity.Market, identity.WorldCode, identity.WorldNumber);
        var worldId = (long)(await world.ExecuteScalarAsync(ct))!;
        var usernameKey = identity.Username.ToUpperInvariant();

        await using var lookup = new NpgsqlCommand("""
            SELECT id FROM players WHERE world_id = $1 AND
            (game_id = $2 OR (username_key = $3 AND ($2 IS NULL OR game_id IS NULL)))
            ORDER BY (game_id IS NOT NULL) DESC, id LIMIT 2
            """, connection, transaction);
        Add(lookup, worldId, (object?)identity.PlayerId ?? DBNull.Value, usernameKey);
        lookup.Parameters[1].NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.Bigint;
        long? playerId = null;
        await using (var rows = await lookup.ExecuteReaderAsync(ct))
        {
            if (await rows.ReadAsync(ct))
                playerId = rows.GetInt64(0);
            if (identity.PlayerId is null && await rows.ReadAsync(ct))
                playerId = null;
        }

        await using var player = new NpgsqlCommand(playerId.HasValue ? """
            UPDATE players SET game_id = COALESCE($2, game_id), username = $3, username_key = $4
            WHERE id = $1 RETURNING id
            """ : """
            INSERT INTO players (world_id, game_id, username, username_key)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (world_id, username_key) WHERE game_id IS NULL
            DO UPDATE SET username = EXCLUDED.username RETURNING id
            """, connection, transaction);
        Add(player, playerId ?? worldId, (object?)identity.PlayerId ?? DBNull.Value, identity.Username, usernameKey);
        player.Parameters[1].NpgsqlDbType = NpgsqlTypes.NpgsqlDbType.Bigint;
        var id = (long)(await player.ExecuteScalarAsync(ct))!;

        await using var client = new NpgsqlCommand("""
            INSERT INTO clients (id, installation_id, player_id, version, paused, last_seen)
            VALUES ($1, $2, $3, $4, $5, now())
            ON CONFLICT (installation_id, player_id) DO UPDATE
            SET version = EXCLUDED.version, paused = EXCLUDED.paused, last_seen = now()
            RETURNING id
            """, connection, transaction);
        Add(client, Guid.NewGuid(), identity.InstallationId, id, identity.Version, identity.Paused);
        var clientId = (Guid)(await client.ExecuteScalarAsync(ct))!;
        await transaction.CommitAsync(ct);
        return clientId;
    }

    public async Task<List<Diagnostic>> Pending(Guid clientId, CancellationToken ct)
    {
        await using var sql = data.CreateCommand("""
            SELECT id, kind, expires_at FROM commands
            WHERE client_id = $1 AND status IN ('Pending', 'Acknowledged') AND expires_at > now()
            ORDER BY created_at LIMIT 50
            """);
        Add(sql, clientId);
        await using var rows = await sql.ExecuteReaderAsync(ct);
        var result = new List<Diagnostic>();
        while (await rows.ReadAsync(ct))
            result.Add(new(rows.GetGuid(0), rows.GetString(1), rows.GetDateTime(2)));
        return result;
    }

    public async Task<bool> Enqueue(Guid clientId, CancellationToken ct)
    {
        await using var sql = data.CreateCommand("""
            INSERT INTO commands (id, client_id, kind, status, created_at, expires_at)
            SELECT $1, id, 'diagnostic', 'Pending', now(), now() + interval '10 minutes'
            FROM clients WHERE id = $2
            """);
        Add(sql, Guid.NewGuid(), clientId);
        return await sql.ExecuteNonQueryAsync(ct) == 1;
    }

    public async Task<bool> Acknowledge(Guid clientId, Guid commandId, CancellationToken ct)
    {
        await using var sql = data.CreateCommand("""
            UPDATE commands SET status = 'Acknowledged', acknowledged_at = COALESCE(acknowledged_at, now())
            WHERE client_id = $1 AND id = $2 AND status IN ('Pending', 'Acknowledged') AND expires_at > now()
            """);
        Add(sql, clientId, commandId);
        return await sql.ExecuteNonQueryAsync(ct) == 1;
    }

    public async Task Finish(Guid clientId, Guid commandId, bool success, string detail, CancellationToken ct)
    {
        await using var sql = data.CreateCommand("""
            WITH finished AS (
                UPDATE commands SET status = $3, detail = $4, finished_at = now()
                WHERE client_id = $1 AND id = $2 AND status = 'Acknowledged' AND expires_at > now()
                RETURNING client_id, detail
            )
            UPDATE clients SET last_error = finished.detail
            FROM finished WHERE clients.id = finished.client_id AND $3 = 'Failed'
            """);
        Add(sql, clientId, commandId, success ? "Completed" : "Failed", detail);
        await sql.ExecuteNonQueryAsync(ct);
    }

    public async Task<List<ClientRow>> Clients(CancellationToken ct)
    {
        await using var sql = data.CreateCommand("""
            SELECT c.id, w.market, w.code, w.number, p.username, c.version, c.paused, c.last_seen, c.last_error
            FROM clients c JOIN players p ON p.id = c.player_id JOIN worlds w ON w.id = p.world_id
            ORDER BY w.code, p.username, c.last_seen DESC
            """);
        await using var rows = await sql.ExecuteReaderAsync(ct);
        var result = new List<ClientRow>();
        while (await rows.ReadAsync(ct))
            result.Add(new(rows.GetGuid(0), rows.GetString(1), rows.GetString(2), rows.GetInt32(3),
                rows.GetString(4), rows.GetString(5), rows.GetBoolean(6), rows.GetDateTime(7), ReadText(rows, 8)));
        return result;
    }

    public async Task<List<CommandRow>> History(CancellationToken ct)
    {
        await using var expiry = data.CreateCommand("""
            UPDATE commands SET status = 'Expired', finished_at = expires_at,
                detail = 'The command deadline passed before a result was received.'
            WHERE status IN ('Pending', 'Acknowledged') AND expires_at <= now()
            """);
        await expiry.ExecuteNonQueryAsync(ct);
        await using var sql = data.CreateCommand("""
            SELECT id, client_id, status, created_at, expires_at, acknowledged_at, finished_at, detail
            FROM commands ORDER BY created_at DESC LIMIT 100
            """);
        await using var rows = await sql.ExecuteReaderAsync(ct);
        var result = new List<CommandRow>();
        while (await rows.ReadAsync(ct))
            result.Add(new(rows.GetGuid(0), rows.GetGuid(1), rows.GetString(2), rows.GetDateTime(3),
                rows.GetDateTime(4), ReadTime(rows, 5), ReadTime(rows, 6), ReadText(rows, 7)));
        return result;
    }

    static DateTime? ReadTime(NpgsqlDataReader reader, int ordinal) => reader.IsDBNull(ordinal) ? null : reader.GetDateTime(ordinal);
    static string? ReadText(NpgsqlDataReader reader, int ordinal) => reader.IsDBNull(ordinal) ? null : reader.GetString(ordinal);

    static void Add(NpgsqlCommand command, params object[] values)
    {
        foreach (var value in values)
            command.Parameters.Add(new NpgsqlParameter { Value = value });
    }
}
