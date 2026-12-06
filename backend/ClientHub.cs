using System.Text.RegularExpressions;
using Microsoft.AspNetCore.SignalR;

sealed class ClientHub(Store store) : Hub
{
    public async Task<Registration> Sync(Identity identity)
    {
        if (identity.InstallationId == Guid.Empty || identity.Market is null ||
            !Regex.IsMatch(identity.Market, @"\A[a-z]{2,3}\z") ||
            identity.WorldNumber <= 0 || identity.WorldCode != identity.Market + identity.WorldNumber ||
            identity.PlayerId is <= 0 || string.IsNullOrWhiteSpace(identity.Username) ||
            identity.Username.Length > 80 || string.IsNullOrWhiteSpace(identity.Version) || identity.Version.Length > 32)
            throw new HubException("Invalid game identity.");

        var id = await store.Register(identity, Context.ConnectionAborted);
        if (!IsRegistered(id))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, id.ToString(), Context.ConnectionAborted);
            Context.Items[id] = true;
        }

        return new(id, identity.Paused ? [] : await store.Pending(id, Context.ConnectionAborted));
    }

    public async Task Unregister(Guid clientId)
    {
        if (!Context.Items.Remove(clientId))
            return;
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, clientId.ToString(), Context.ConnectionAborted);
    }

    public Task<bool> Acknowledge(Guid clientId, Guid commandId) => IsRegistered(clientId)
        ? store.Acknowledge(clientId, commandId, Context.ConnectionAborted)
        : throw new HubException("Client must register first.");

    public Task Complete(Guid clientId, Guid commandId, bool success, string detail)
    {
        if (!IsRegistered(clientId) || string.IsNullOrWhiteSpace(detail) || detail.Length > 500)
            throw new HubException("Invalid diagnostic result.");
        return store.Finish(clientId, commandId, success, detail, Context.ConnectionAborted);
    }

    bool IsRegistered(Guid clientId) => Context.Items.ContainsKey(clientId);
}
