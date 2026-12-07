namespace tbc.Services
{
    public record BotRunResult(string ContainerId, int Port);

    public interface IDockerBotBuilder
    {
        Task<BotRunResult> CreateAndRunBot(
            string botCode,
            string botProj,
            string botDocker,
            string telegramToken,
            int botId,
            int hostPort = 0
        );

        Task StopAndRemoveBot(string containerId);

        Task<string> ResolveNetworkNameAsync(CancellationToken ct = default);
    }
}
