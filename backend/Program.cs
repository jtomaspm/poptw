using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.SignalR;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
builder.Configuration["AllowedHosts"] ??= "localhost;127.0.0.1";
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);

var database = new NpgsqlConnectionStringBuilder
{
    Host = builder.Configuration["Database:Host"] ?? "localhost",
    Port = builder.Configuration.GetValue("Database:Port", 5432),
    Database = builder.Configuration["Database:Name"] ?? "poptw",
    Username = builder.Configuration["Database:User"] ?? "poptw",
    Password = builder.Configuration["Database:Password"] ?? throw new InvalidOperationException("Set Database:Password.")
};
builder.Services.AddSingleton(_ => NpgsqlDataSource.Create(database.ConnectionString));
builder.Services.AddSingleton<Store>();
builder.Services.AddSignalR(options => options.KeepAliveInterval = TimeSpan.FromSeconds(15));
builder.Services.AddAntiforgery(options => options.Cookie.SameSite = SameSiteMode.Strict);

var app = builder.Build();
var onlineWindow = TimeSpan.FromSeconds(Math.Max(25, app.Configuration.GetValue("OnlineWindowSeconds", 55)));
var store = app.Services.GetRequiredService<Store>();
for (var attempt = 1; ; attempt++)
{
    try
    {
        await store.Initialize();
        break;
    }
    catch (NpgsqlException error) when (error.IsTransient && attempt < 10)
    {
        app.Logger.LogWarning("Waiting for PostgreSQL (attempt {Attempt}).", attempt);
        await Task.Delay(TimeSpan.FromSeconds(2));
    }
}

app.UseStaticFiles();
app.MapGet("/health", () => Results.Ok(new { status = "ready" }));
app.MapGet("/extension/check", () => Results.NoContent());
app.MapHub<ClientHub>("/extension/hub");

app.MapGet("/", async (HttpContext context, Store store, IAntiforgery antiforgery, CancellationToken ct) =>
{
    context.Response.Headers.CacheControl = "no-store";
    context.Response.Headers.ContentSecurityPolicy = "default-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'";
    var form = antiforgery.GetAndStoreTokens(context);
    return Results.Content(Dashboard.Render(await store.Clients(ct), await store.History(ct), form, onlineWindow),
        "text/html; charset=utf-8");
});

app.MapPost("/diagnostic/{clientId:guid}", async (Guid clientId, HttpContext context, Store store,
    IAntiforgery antiforgery, IHubContext<ClientHub> hub, CancellationToken ct) =>
{
    try
    {
        await antiforgery.ValidateRequestAsync(context);
    }
    catch (AntiforgeryValidationException)
    {
        return Results.BadRequest("Invalid dashboard form.");
    }

    if (!await store.Enqueue(clientId, ct))
        return Results.NotFound();
    await hub.Clients.Group(clientId.ToString()).SendAsync("CommandsAvailable", ct);
    return Results.Redirect("/");
});

app.Run();
