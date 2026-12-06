using System.Globalization;
using System.Net;
using System.Text;
using Microsoft.AspNetCore.Antiforgery;

static class Dashboard
{
    public static string Render(List<ClientRow> clients, List<CommandRow> commands,
        AntiforgeryTokenSet form, TimeSpan onlineWindow)
    {
        var now = DateTime.UtcNow;
        var html = new StringBuilder("""
            <!doctype html>
            <html lang="en">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1">
              <title>poptw · Dashboard</title>
              <link rel="stylesheet" href="/dashboard.css">
            </head>
            <body><main>
              <header><h1>Operator dashboard</h1><a href="/">Refresh</a></header>
              <section><h2>Browser clients</h2>
            """);
        if (clients.Count == 0)
            html.Append("<p>No browser clients have registered.</p>");
        else
        {
            html.Append("""
                <div class="scroll"><table><thead><tr><th>Player</th><th>Market / world</th><th>Status</th>
                <th>Version</th><th>Last seen (UTC)</th><th>Recent error</th><th>Action</th></tr></thead><tbody>
                """);
            foreach (var client in clients)
            {
                var state = now - client.LastSeen > onlineWindow ? "Offline" : client.Paused ? "Paused" : "Online";
                html.Append($"""
                    <tr><th scope="row">{Escape(client.Username)}</th>
                    <td>{Escape(client.Market.ToUpperInvariant())} · {client.WorldNumber} ({Escape(client.World)})</td>
                    <td><span class="state {state.ToLowerInvariant()}">{state}</span></td>
                    <td>{Escape(client.Version)}</td><td>{Time(client.LastSeen)}</td><td>{Escape(client.Error)}</td>
                    <td><form method="post" action="/diagnostic/{client.Id}">
                    <input type="hidden" name="{Escape(form.FormFieldName)}" value="{Escape(form.RequestToken)}">
                    <button type="submit">Send diagnostic</button></form></td></tr>
                    """);
            }
            html.Append("</tbody></table></div>");
        }
        html.Append("</section><section><h2>Diagnostic history</h2>");
        if (commands.Count == 0)
            html.Append("<p>No diagnostics have been queued.</p>");
        else
        {
            var labels = clients.ToDictionary(client => client.Id, client => $"{client.Username} · {client.World}");
            html.Append("""
                <div class="scroll"><table><thead><tr><th>Client</th><th>Status</th><th>Queued (UTC)</th>
                <th>Acknowledged (UTC)</th><th>Finished (UTC)</th><th>Deadline (UTC)</th><th>Result</th></tr></thead><tbody>
                """);
            foreach (var command in commands)
            {
                html.Append($"""
                    <tr><th scope="row">{Escape(labels.GetValueOrDefault(command.ClientId) ?? command.ClientId.ToString())}
                    <small>{command.Id}</small></th><td><span class="state {command.Status.ToLowerInvariant()}">{command.Status}</span></td>
                    <td>{Time(command.CreatedAt)}</td><td>{Time(command.AcknowledgedAt)}</td><td>{Time(command.FinishedAt)}</td>
                    <td>{Time(command.ExpiresAt)}</td><td>{Escape(command.Detail)}</td></tr>
                    """);
            }
            html.Append("</tbody></table></div>");
        }
        return html.Append("</section></main></body></html>").ToString();
    }

    static string Escape(string? text) => WebUtility.HtmlEncode(text ?? "—");
    static string Time(DateTime? date) => date?.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture) ?? "—";
}
