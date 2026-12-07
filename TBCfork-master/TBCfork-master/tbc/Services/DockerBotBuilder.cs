using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace tbc.Services
{
    public class DockerBotBuilder : IDockerBotBuilder
    {
        private readonly string _tmplDir;
        private readonly IConfiguration _config;
        private readonly IHostEnvironment _env;
        private string? _networkName;

        public DockerBotBuilder(IWebHostEnvironment env)
        {
            _tmplDir = Path.Combine(env.ContentRootPath, "Templates");
            _config = new ConfigurationBuilder()
                .AddEnvironmentVariables()
                .Build();
            _env = env;
            Console.WriteLine($"[DockerBotBuilder] Templates directory: {_tmplDir}");
        }

        public async Task<string> ResolveNetworkNameAsync(CancellationToken ct = default)
        {
            if (_networkName is not null) return _networkName;

            var explicitName = Environment.GetEnvironmentVariable("BOT_DOCKER_NETWORK");
            if (!string.IsNullOrWhiteSpace(explicitName))
            {
                _networkName = explicitName.Trim();
                Console.WriteLine($"[DockerBotBuilder] Network from BOT_DOCKER_NETWORK: {_networkName}");
                return _networkName;
            }

            var hostName = Environment.GetEnvironmentVariable("HOSTNAME");
            if (!string.IsNullOrWhiteSpace(hostName))
            {
                try
                {
                    var names = await RunProcessAsync(
                        "docker",
                        new[]
                        {
                            "inspect",
                            hostName,
                            "--format",
                            "{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}"
                        },
                        ct);

                    var network = names
                        .Split(new[] { ' ', '\n', '\r', '\t' }, StringSplitOptions.RemoveEmptyEntries)
                        .FirstOrDefault();

                    if (!string.IsNullOrEmpty(network))
                    {
                        _networkName = network;
                        Console.WriteLine($"[DockerBotBuilder] Network from API container: {_networkName}");
                        return _networkName;
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine($"[DockerBotBuilder] Не удалось определить сеть контейнера API: {ex.Message}");
                }
            }

            var composeProject = Environment.GetEnvironmentVariable("COMPOSE_PROJECT_NAME");
            _networkName = string.IsNullOrWhiteSpace(composeProject)
                ? "bridge"
                : $"{composeProject}_default";

            Console.WriteLine($"[DockerBotBuilder] Network fallback: {_networkName}");
            return _networkName;
        }

        public async Task<BotRunResult> CreateAndRunBot(
            string botCode,
            string botProj,
            string botDocker,
            string telegramToken,
            int botId,
            int hostPort = 0)
        {
            var portMapping = await ReservePortAsync(hostPort);
            var networkName = await ResolveNetworkNameAsync();

            var folderName = "bot_" + Guid.NewGuid().ToString("N");
            var basePath = Path.Combine(Path.GetTempPath(), folderName);
            Directory.CreateDirectory(basePath);
            Console.WriteLine($"[DockerBotBuilder] Working dir: {basePath}");

            var projPath = Path.Combine(basePath, "BotCode.csproj");
            File.WriteAllText(projPath, botProj);
            Console.WriteLine($"[DockerBotBuilder] Wrote csproj to {projPath} (length={botProj.Length})");

            var codePath = Path.Combine(basePath, "Program.cs");
            File.WriteAllText(codePath, botCode);
            Console.WriteLine($"[DockerBotBuilder] Wrote Program.cs to {codePath} (length={botCode.Length})");

            var dfPath = Path.Combine(basePath, "Dockerfile");
            File.WriteAllText(dfPath, botDocker);
            Console.WriteLine($"[DockerBotBuilder] Wrote Dockerfile to {dfPath} (length={botDocker.Length})");

            var imageTag = $"bot_{Guid.NewGuid():N}";
            var containerName = $"tbc-bot-{botId}";
            var volumeName = $"tbc-bot-{botId}-data";
            Console.WriteLine($"[DockerBotBuilder] Image tag = {imageTag}, container = {containerName}");

            Console.WriteLine($"[DockerBotBuilder] Building image…");
            var buildOut = await RunProcessAsync(
                "docker",
                new[] { "build", "-t", imageTag, basePath },
                default);
            Console.WriteLine($"[DockerBotBuilder] Build output:\n{buildOut}");

            Console.WriteLine($"[DockerBotBuilder] Running container in network '{networkName}'…");
            var volume = volumeName;

            await TryRunProcessAsync("docker", new[] { "rm", "-f", containerName }, default);

            var containerId = (await RunProcessAsync(
                "docker",
                new[]
                {
                    "run", "-d",
                    "--name", containerName,
                    "--network", networkName,
                    "--restart", "unless-stopped",
                    "-v", volume + ":/data",
                    "-p", $"{portMapping.Port}:8080",
                    "-e", $"BOT_ID={imageTag}",
                    "-e", $"TELEGRAM_TOKEN={telegramToken}",
                    imageTag
                },
                default)).Trim();

            Console.WriteLine($"[DockerBotBuilder] Run output (containerId): {containerId}");
            Console.WriteLine($"[DockerBotBuilder] Мини-сайт бота: http://localhost:{portMapping.Port}");
            Console.WriteLine($"[DockerBotBuilder] === CreateAndRunBot end ===");

            return new BotRunResult(containerId, portMapping.Port);
        }

        private static async Task<(int Port, bool Owned)> ReservePortAsync(int requested)
        {
            if (requested > 0) return (requested, false);

            for (var port = 9100; port < 9600; port++)
            {
                try
                {
                    var used = await RunProcessAsync(
                        "docker",
                        new[] { "ps", "-a", "--filter", $"publish={port}", "--format", "{{.ID}}" },
                        default);

                    if (string.IsNullOrWhiteSpace(used))
                        return (port, true);
                }
                catch
                {
                    return (port, true);
                }
            }

            throw new InvalidOperationException("Не удалось найти свободный порт для панели бота");
        }

        public async Task StopAndRemoveBot(string containerId)
        {
            Console.WriteLine($"[DockerBotBuilder] Stopping container {containerId}");
            await RunProcessAsync("docker", new[] { "stop", containerId }, default);
            Console.WriteLine($"[DockerBotBuilder] Removing container {containerId}");
            await RunProcessAsync("docker", new[] { "rm", containerId }, default);
        }

        private static async Task TryRunProcessAsync(
            string fileName,
            string[] arguments,
            CancellationToken ct)
        {
            try { await RunProcessAsync(fileName, arguments, ct); }
            catch (Exception ex)
            {
                Console.WriteLine($"[DockerBotBuilder] игнорируем: {ex.Message}");
            }
        }

        private static async Task<string> RunProcessAsync(
            string fileName,
            string[] arguments,
            CancellationToken ct)
        {
            Console.WriteLine($"[DockerBotBuilder] >>> {fileName} {string.Join(' ', arguments)}");

            var psi = new ProcessStartInfo(fileName)
            {
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                UseShellExecute = false
            };

            foreach (var arg in arguments)
                psi.ArgumentList.Add(arg);

            using var proc = Process.Start(psi)
                ?? throw new InvalidOperationException($"Не удалось запустить {fileName}");

            var outpTask = proc.StandardOutput.ReadToEndAsync(ct);
            var errTask = proc.StandardError.ReadToEndAsync(ct);

            await proc.WaitForExitAsync(ct);

            var outp = await outpTask;
            var err = await errTask;

            Console.WriteLine($"[DockerBotBuilder] <<< exitCode={proc.ExitCode}");
            if (!string.IsNullOrEmpty(outp)) Console.WriteLine($"[DockerBotBuilder] STDOUT:\n{outp}");
            if (!string.IsNullOrEmpty(err)) Console.WriteLine($"[DockerBotBuilder] STDERR:\n{err}");

            if (proc.ExitCode != 0)
                throw new Exception($"{fileName} {string.Join(' ', arguments)} failed with code {proc.ExitCode}: {err}");

            return outp;
        }
    }
}
