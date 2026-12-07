using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using tbc.Data;
using tbc.Models.DTO;
using tbc.Models.Entities;
using tbc.Models.Requests;
using tbc.Services.CodeGen;

namespace tbc.Services
{
    public class BotService : IBotService
    {
        private readonly AppDbContext _db;
        private readonly IDockerBotBuilder _builder;
        private readonly string _templatesPath;

        public BotService(AppDbContext db,
                          IDockerBotBuilder builder,
                          IWebHostEnvironment env)
        {
            _db = db;
            _builder = builder;
            _templatesPath = Path.Combine(env.ContentRootPath, "Templates");
        }

        public Task<IEnumerable<BotListDto>> ListAsync() =>
            _db.BotInstances
               .AsNoTracking()
               .OrderBy(b => b.Id)
               .Select(b => new BotListDto(b.Id, b.Name, b.AdminId, b.ContainerId, b.Port, b.Status, b.CreatedAt))
               .ToListAsync()
               .ContinueWith(t => (IEnumerable<BotListDto>)t.Result);

        public async Task<BotDto> CreateAsync(CreateBotRequest req)
        {
            var bot = new BotInstance
            {
                Name = req.Name,
                Token = req.TelegramToken,
                AdminId = req.AdminId,
                Status = "Creating",
                CreatedAt = DateTime.UtcNow
            };
            _db.BotInstances.Add(bot);
            await _db.SaveChangesAsync();

            _db.BotSchemas.Add(new BotSchema
            {
                BotInstanceId = bot.Id,
                Content = req.Schema.GetRawText(),
                CreatedAt = DateTime.UtcNow
            });
            await _db.SaveChangesAsync();

            await RestartContainerAsync(bot, initialStatus: "Running");

            return ToDto(bot);
        }

        public async Task<BotDto?> UpdateAsync(int id, UpdateBotRequest req)
        {
            var bot = await _db.BotInstances.FindAsync(id);
            if (bot is null) return null;

            bot.Name = req.Name;
            bot.Token = req.TelegramToken;
            bot.AdminId = req.AdminId;
            await _db.SaveChangesAsync();
            return ToDto(bot);
        }

        public Task<BotDto?> GetByIdAsync(int id) =>
            _db.BotInstances
               .AsNoTracking()
               .Where(b => b.Id == id)
               .Select(b => new BotDto(b.Id, b.Name, b.Token, b.AdminId, b.ContainerId, b.Port, b.Status, b.CreatedAt))
               .FirstOrDefaultAsync();

        public async Task<bool> DeleteAsync(int id)
        {
            var bot = await _db.BotInstances.FindAsync(id);
            if (bot is null) return false;

            if (!string.IsNullOrEmpty(bot.ContainerId))
            {
                try { await _builder.StopAndRemoveBot(bot.ContainerId); }
                catch {  }
            }

            _db.BotInstances.Remove(bot);
            await _db.SaveChangesAsync();
            return true;
        }

        public async Task<bool> StopAsync(int id)
        {
            var bot = await _db.BotInstances.FindAsync(id);
            if (bot is null || string.IsNullOrEmpty(bot.ContainerId)) return false;

            try
            {
                await _builder.StopAndRemoveBot(bot.ContainerId);
                bot.Status = "Stopped";
                bot.ContainerId = null;
                await _db.SaveChangesAsync();
                return true;
            }
            catch
            {
                return false;
            }
        }

        public async Task<bool> StartAsync(int id)
        {
            var bot = await _db.BotInstances.FindAsync(id);
            if (bot is null) return false;

            await RestartContainerAsync(bot,initialStatus: "Running");
            return bot.Status == "Running";
        }

        public async Task<BotDto?> RebuildAsync(int id, UpdateBotRequest req)
        {
            var bot = await _db.BotInstances.FindAsync(id);
            if (bot is null) return null;

            bot.Name = req.Name;
            bot.Token = req.TelegramToken;
            bot.AdminId = req.AdminId;
            await _db.SaveChangesAsync();

            await RestartContainerAsync(bot, initialStatus: "Running");
            return ToDto(bot);
        }


        private BotDto ToDto(BotInstance b)
            => new BotDto(b.Id, b.Name, b.Token, b.AdminId, b.ContainerId, b.Port, b.Status, b.CreatedAt);

        private async Task RestartContainerAsync(
            BotInstance bot,
            string initialStatus)
        {
            Console.WriteLine($"[BotService] === RestartContainerAsync start for BotId={bot.Id} ===");
            Console.WriteLine($"[BotService] templatesPath = {_templatesPath}");

            if (!string.IsNullOrEmpty(bot.ContainerId))
            {
                Console.WriteLine($"[BotService] Stopping old container: {bot.ContainerId}");
                try { await _builder.StopAndRemoveBot(bot.ContainerId); }
                catch (Exception ex) { Console.WriteLine($"[BotService] WARNING: StopAndRemove failed: {ex.Message}"); }
                bot.ContainerId = null;
            }

            bot.Status = initialStatus;
            await _db.SaveChangesAsync();
            Console.WriteLine($"[BotService] Status set to '{initialStatus}' in DB");

            if (!long.TryParse(bot.AdminId?.Trim(), out var adminChatId))
                throw new ArgumentException("Admin Chat ID должен быть числом (например, 1202503239).");

            var schemaJson = await _db.BotSchemas
                .AsNoTracking()
                .Where(s => s.BotInstanceId == bot.Id)
                .OrderByDescending(s => s.CreatedAt)
                .Select(s => s.Content)
                .FirstOrDefaultAsync()
                ?? throw new InvalidOperationException("Schema not found");
            Console.WriteLine($"[BotService] Loaded schema JSON length={schemaJson.Length}");

            var root = JToken.Parse(schemaJson);
            var clean = new JObject(
                new JProperty("nodes", new JArray(root["nodes"]!
                    .Select(n => new JObject(
                        new JProperty("id", n["id"]!),
                        new JProperty("type", n["type"]!),
                        new JProperty("data", n["data"]!)
                    )))),
                new JProperty("edges", new JArray(root["edges"]!
                    .Select(e => new JObject(
                        new JProperty("source", e["source"]!),
                        new JProperty("target", e["target"]!)
                    ))))
            );
            var cleanJson = clean.ToString(Formatting.None);
            Console.WriteLine($"[BotService] Clean JSON length={cleanJson.Length}");
            Console.WriteLine($"[BotService] AdminId = {adminChatId}");
            Console.WriteLine($"[BotService] Calling SchemaCodeGenerator.GenerateCode...");
            var (generatedCode, generatedProj, generatedDocker) =
                SchemaCodeGenerator.GenerateCode(
                    schemaJson: cleanJson,
                    telegramToken: bot.Token,
                    BotId : bot.Id,
                    adminChatId: adminChatId,
                    templatesPath: _templatesPath);
            Console.WriteLine($"[BotService] GeneratedCode length={generatedCode.Length}");
            Console.WriteLine($"[BotService] GeneratedProj length={generatedProj.Length}");
            Console.WriteLine($"[BotService] GeneratedDocker length={generatedDocker.Length}");

            Console.WriteLine($"[BotService] Final code length={generatedCode.Length}, proj length={generatedProj.Length}, docker length={generatedDocker.Length}");
            try
            {
                Console.WriteLine($"[BotService] Invoking DockerBotBuilder.CreateAndRunBot...");
                var run = await _builder.CreateAndRunBot(
                    botCode: generatedCode,
                    botProj: generatedProj,
                    botDocker: generatedDocker,
                    telegramToken: bot.Token,
                    botId: bot.Id,
                    hostPort: bot.Port ?? 0);
                bot.ContainerId = run.ContainerId;
                bot.Port = run.Port;
                bot.Status = "Running";
                Console.WriteLine($"[BotService] Контейнер запущен: {run.ContainerId}, панель: порт {run.Port}");
            }
            catch (Exception ex)
            {
                bot.Status = "Error";
                bot.ContainerId = null;
                Console.WriteLine($"[BotService] ERROR: CreateAndRunBot failed: {ex.Message}");
                await _db.SaveChangesAsync();
                throw;
            }

            await _db.SaveChangesAsync();
            Console.WriteLine($"[BotService] === RestartContainerAsync end for BotId={bot.Id} ===");
        }
    }
}
