#nullable enable
using System;
using System.Collections.Concurrent;
using System.Threading.Channels;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.Sqlite;
using Telegram.Bot;
using Telegram.Bot.Polling;
using Telegram.Bot.Types;
using Telegram.Bot.Types.ReplyMarkups;

namespace GeneratedBot
{
    class Program
    {
        private static readonly ConcurrentDictionary<long, WaitForResponseResult> _pendingQuestion = new();

        {{ for node in Nodes }}
            {{ if node.Type == "TextNode" }}
        static readonly TextNode {{ node.VarName }}
            = new TextNode({{ node.ConstructorArgs }})
        {
            {{ if node.HasLogUsage    }}LogUsage    = {{ node.LogUsage }},{{ end }}
            {{ if node.HasNotifyAdmin }}NotifyAdmin = {{ node.NotifyAdmin }},{{ end }}
            {{ if node.HasSaveToDb    }}SaveToDb    = {{ node.SaveToDb }},{{ end }}
            {{ if node.HasDelete      }}DeleteAfter = {{ node.DeleteAfter }},{{ end }}
            {{ if node.HasDuration    }}DurationSeconds = {{ node.DurationSeconds }},{{ end }}
        };
            {{ end }}

            {{ if node.Type == "DelayNode" }}
        static readonly DelayNode {{ node.VarName }}
            = new DelayNode({{ node.ConstructorArgs }})
        {
            {{ if node.HasLogUsage    }}LogUsage    = {{ node.LogUsage }},{{ end }}
            {{ if node.HasNotifyAdmin }}NotifyAdmin = {{ node.NotifyAdmin }},{{ end }}
            {{ if node.HasSaveToDb    }}SaveToDb    = {{ node.SaveToDb }},{{ end }}
        };
            {{ end }}

            {{ if node.Type == "QuestionNode" }}
        static readonly QuestionNode {{ node.VarName }}
            = new QuestionNode({{ node.ConstructorArgs }})
        {
            {{ if node.HasLogUsage    }}LogUsage    = {{ node.LogUsage }},{{ end }}
            {{ if node.HasNotifyAdmin }}NotifyAdmin = {{ node.NotifyAdmin }},{{ end }}
            {{ if node.HasSaveToDb    }}SaveToDb    = {{ node.SaveToDb }},{{ end }}
            {{ if node.HasDelete      }}DeleteAfter = {{ node.DeleteAfter }},{{ end }}
        };
            {{ end }}
        {{ end }}

        {{ for node in Nodes }}
            {{ if node.Type == "ActionNode" }}
        static readonly ActionNode {{ node.VarName }}
            = new ActionNode({{ node.ConstructorArgs }})
        {
            {{ if node.HasLogUsage    }}LogUsage    = {{ node.LogUsage }},{{ end }}
            {{ if node.HasNotifyAdmin }}NotifyAdmin = {{ node.NotifyAdmin }},{{ end }}
            {{ if node.HasSaveToDb    }}SaveToDb    = {{ node.SaveToDb }},{{ end }}
            {{ if node.HasDelete      }}DeleteAfter = {{ node.DeleteAfter }},{{ end }}
            {{ if node.HasColumnLayout      }}ColumnLayout = {{ node.ColumnLayout }},{{ end }}
        };
            {{ end }}
        {{ end }}

        static Program()
        {
            BotConfig.AdminChatId = {{ AdminChatId }};
            BotConfig.BotId = {{ BotId }};
            {{ for link in Links }}
            {{ link.ParentVar }}.Next = {{ link.ChildVar }};
            {{ end }}

            {{ for node in Nodes }}
                {{ if node.Type == "ActionNode" }}
                    {{ for btn in node.Buttons }}
            {{ node.VarName }}.Buttons.Add((
                "{{ btn.Item1 }}",
                {{ if btn.Item2 != "null" }}{{ btn.Item2 }}{{ else }}null{{ end }}
            ));
                    {{ end }}
                {{ end }}
            {{ end }}
        }

        static async Task Main()
        {
            Console.WriteLine("[Bot] запуск, id={{ BotId }}");

            var store = new BotStore(BotConfig.DbPath);
            store.Init();
            BotConfig.Store = store;

            StartWebInterface(store);

            // Читаем токен из docker run -e TELEGRAM_TOKEN, не вшиваем в образ
var botToken = Environment.GetEnvironmentVariable("TELEGRAM_TOKEN") ?? "{{ TelegramToken }}";
var bot = new TelegramBotClient(botToken);
            try
            {
                await bot.DeleteWebhook();
                bot.StartReceiving(UpdateHandler, ErrorHandler);
                Console.WriteLine("[Bot] запущен");
            }
            catch (Exception ex)
            {
                store.Log(0, "error", "Telegram", ex.Message, ex.GetType().Name);
                Console.WriteLine($"[Bot] не удалось подключиться к Telegram: {ex.Message}");
            }

            await Task.Delay(-1);
        }

        static void StartWebInterface(BotStore store)
        {
            var web = WebApplication.CreateBuilder().Build();
            web.Urls.Add(BotConfig.WebUrl);

            web.MapGet("/", () => Results.Content(Pages.Dashboard(), "text/html; charset=utf-8"));
            web.MapGet("/api/stats", () => Results.Json(store.Stats()));
            web.MapGet("/api/logs", (int? limit) => Results.Json(store.Recent(limit ?? 200)));
            web.MapGet("/health", () => Results.Text("ok"));
            web.MapGet("/api/events", async (HttpContext ctx) =>
            {
                ctx.Response.ContentType = "text/event-stream";
                ctx.Response.Headers.CacheControl = "no-store";
                ctx.Response.Headers.Connection = "keep-alive";

                var channel = Channel.CreateBounded<object>(32);
                var sub = store.Subscribe(channel.Writer);

                try
                {
                    await ctx.Response.WriteAsync("data: {}\n\n", ctx.RequestAborted);
                    await ctx.Response.Body.FlushAsync(ctx.RequestAborted);

                    await foreach (var data in channel.Reader.ReadAllAsync(ctx.RequestAborted))
                    {
                        var json = System.Text.Json.JsonSerializer.Serialize(data);
                        await ctx.Response.WriteAsync("data: ", ctx.RequestAborted);
                        await ctx.Response.WriteAsync(json, ctx.RequestAborted);
                        await ctx.Response.WriteAsync("\n\n", ctx.RequestAborted);
                        await ctx.Response.Body.FlushAsync(ctx.RequestAborted);
                    }
                }
                finally { store.Unsubscribe(sub); }
            });

            _ = web.RunAsync();
            Console.WriteLine($"[Bot] интерфейс: {BotConfig.WebUrl}");
        }

        static async Task UpdateHandler(ITelegramBotClient bot, Update upd, CancellationToken ct)
        {
            if (upd.Message?.Text is string answer && _pendingQuestion.TryRemove(upd.Message.Chat.Id, out var wr))
            {
                BotConfig.Store?.Log(upd.Message.Chat.Id, "in", nameof(QuestionNode), answer, null);

                var next = wr.OnResponse(answer);
                await Run(next, bot, upd.Message.Chat.Id, ct);
                return;
            }

            if (upd.CallbackQuery is { } cq)
            {
                var chatId = cq.Message?.Chat.Id ?? 0;
                var data = cq.Data;

                try { await bot.AnswerCallbackQuery(cq.Id, cancellationToken: ct); } catch { }

                if (data is not null && ActionNode.TryTakeNext(chatId, data, out var nextA))
                    await Run(nextA, bot, chatId, ct);
                return;
            }

            if (upd.Message?.Text is string cmd)
            {
                var chatId = upd.Message.Chat.Id;
                BotConfig.Store?.Log(chatId, "in", "Command", cmd, null);

                INode? start = cmd switch {
                    {{ for c in Commands }}
                    "{{ c.CommandText }}" => {{ c.NodeVar }},
                    {{ end }}
                    _ => {{ DefaultNodeVar }}
                };
                await Run(start, bot, chatId, ct);
            }
        }

        static Task ErrorHandler(ITelegramBotClient bot, Exception ex, CancellationToken ct)
        {
            BotConfig.Store?.Log(0, "error", "Runtime", ex.Message, ex.GetType().Name);
            Console.WriteLine($"[Bot] ошибка: {ex.Message}");
            return Task.CompletedTask;
        }

        static async Task Run(INode? start, ITelegramBotClient bot, long chatId, CancellationToken ct)
        {
            var current = start;
            while (current != null)
            {
                var result = await current.ExecuteAsync(bot, chatId, ct);
                switch (result)
                {
                    case NextResult nr:
                        current = nr.Next; break;
                    case DelayResult dr:
                        if (dr.Delay > TimeSpan.Zero) await Task.Delay(dr.Delay, ct);
                        current = dr.Next; break;
                    case BranchResult br:
                        current = null; break;
                    case WaitForResponseResult wr:
                        _pendingQuestion[chatId] = wr;
                        current = null; break;
                }
            }
        }
    }
}

namespace GeneratedBot
{
    internal interface INode
    {
        Task<NodeResult> ExecuteAsync(
            ITelegramBotClient bot,
            long chatId,
            CancellationToken ct);
    }

    internal class TextNode : INode
    {
        public string Text { get; }
        public INode? Next { get; set; }

        public bool LogUsage { get; set; }
        public bool NotifyAdmin { get; set; }
        public bool SaveToDb { get; set; }
        public bool DeleteAfter { get; set; }
        public int DurationSeconds { get; set; }

        public TextNode(string text) => Text = text;

        public async Task<NodeResult> ExecuteAsync(
            ITelegramBotClient bot, long chatId, CancellationToken ct)
        {
            if (LogUsage)
                Console.WriteLine($"[TextNode] чат {chatId}: «{Text}»");

            if (NotifyAdmin && BotConfig.AdminChatId.HasValue)
            {
                await bot.SendMessage(
                    chatId: BotConfig.AdminChatId.Value,
                    text: $"[Уведомление] {chatId}: «{Text}»",
                    cancellationToken: ct);
            }

            var msg = await bot.SendMessage(
                chatId: chatId,
                text: Text,
                cancellationToken: ct);

            if (SaveToDb)
                BotConfig.Store?.Log(chatId, "out", nameof(TextNode), Text, null);

            if (DeleteAfter && DurationSeconds > 0)
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(TimeSpan.FromSeconds(DurationSeconds));
                    try { await bot.DeleteMessage(chatId, msg.MessageId, ct); } catch { }
                });
            }

            return new NextResult(Next);
        }
    }

    internal class DelayNode : INode
    {
        public int Seconds { get; }
        public INode? Next { get; set; }
        public bool LogUsage { get; set; }
        public bool NotifyAdmin { get; set; }
        public bool SaveToDb { get; set; }

        public DelayNode(int seconds) => Seconds = seconds;

        public Task<NodeResult> ExecuteAsync(
            ITelegramBotClient bot, long chatId, CancellationToken ct)
        {
            if (LogUsage)
                Console.WriteLine($"[DelayNode] чат {chatId}: пауза {Seconds} с");

            return Task.FromResult<NodeResult>(
                new DelayResult(TimeSpan.FromSeconds(Seconds), Next)
            );
        }
    }

    internal class ActionNode : INode
    {
        public int DurationSeconds { get; set; }
        public bool LogUsage { get; set; }
        public bool NotifyAdmin { get; set; }
        public bool SaveToDb { get; set; }
        public bool DeleteAfter { get; set; }
        public bool ColumnLayout { get; set; }
        public string Text { get; }
        public List<(string Label, INode? Next)> Buttons { get; }

        private static readonly ConcurrentDictionary<
            long,
            (Dictionary<string, INode?> Map, int MessageId, bool Delete, ITelegramBotClient Bot, CancellationToken Ct)
        > _pending = new();

        public ActionNode(string text, List<(string, INode?)> buttons)
        {
            Text = text;
            Buttons = buttons;
        }

        public async Task<NodeResult> ExecuteAsync(
            ITelegramBotClient bot,
            long chatId,
            CancellationToken ct)
        {
            if (LogUsage)
                Console.WriteLine($"[ActionNode] чат {chatId}: меню «{Text}»");

            if (NotifyAdmin && BotConfig.AdminChatId.HasValue)
                await bot.SendMessage(BotConfig.AdminChatId.Value,
                                      $"[Уведомление] {chatId}: меню «{Text}»",
                                      cancellationToken: ct);

            List<List<InlineKeyboardButton>> rows;

            if (ColumnLayout)
            {
                rows = Buttons
                    .Select(b => new List<InlineKeyboardButton> {
                        InlineKeyboardButton.WithCallbackData(b.Label, b.Label)
                    })
                    .ToList();
            }
            else
            {
                int limit = (int)(Text.Length * 0.9);
                rows = new();
                var current = new List<InlineKeyboardButton>();
                int currentMax = 0;

                void Flush()
                {
                    if (current.Count == 0) return;
                    rows.Add(current);
                    current = new();
                    currentMax = 0;
                }

                foreach (var (label, _) in Buttons)
                {
                    int newMax = Math.Max(currentMax, label.Length);
                    int newWidth = newMax * (current.Count + 1);

                    if (current.Count > 0 && newWidth > limit)
                        Flush();

                    current.Add(InlineKeyboardButton.WithCallbackData(label, label));
                    currentMax = newMax;
                }
                Flush();
            }

            var markup = new InlineKeyboardMarkup(rows.Select(r => r.ToArray()));
            var map = Buttons.ToDictionary(b => b.Label, b => b.Next);

            var msg = await bot.SendMessage(chatId, Text,
                                            replyMarkup: markup,
                                            cancellationToken: ct);

            if (SaveToDb)
                BotConfig.Store?.Log(chatId, "out", nameof(ActionNode), Text, null);

            _pending[chatId] = (map, msg.MessageId, DeleteAfter, bot, ct);
            return new BranchResult(markup, map);
        }

        public static bool TryTakeNext(
            long chatId,
            string data,
            out INode? next)
        {
            next = null;
            if (_pending.TryRemove(chatId, out var entry) &&
                entry.Map.TryGetValue(data, out next))
            {
                if (entry.Delete && entry.MessageId != 0)
                {
                    _ = Task.Run(async () =>
                    {
                        await Task.Delay(TimeSpan.FromSeconds(1));
                        try { await entry.Bot.DeleteMessage(chatId, entry.MessageId, entry.Ct); } catch { }
                    });
                }

                BotConfig.Store?.Log(chatId, "in", nameof(ActionNode), string.Empty, data);
                return true;
            }
            return false;
        }
    }

    internal class QuestionNode : INode
    {
        public string Text { get; }
        public INode? Next { get; set; }

        public bool LogUsage { get; set; }
        public bool NotifyAdmin { get; set; }
        public bool SaveToDb { get; set; }
        public bool DeleteAfter { get; set; }
        public int DurationSeconds { get; set; }

        public QuestionNode(string text) => Text = text;

        public async Task<NodeResult> ExecuteAsync(
            ITelegramBotClient bot,
            long chatId,
            CancellationToken ct)
        {
            if (LogUsage)
                Console.WriteLine($"[QuestionNode] чат {chatId}: вопрос «{Text}»");

            if (NotifyAdmin && BotConfig.AdminChatId.HasValue)
            {
                await bot.SendMessage(
                    chatId: BotConfig.AdminChatId.Value,
                    text: $"[Уведомление] {chatId}: вопрос «{Text}»",
                    cancellationToken: ct);
            }

            var questionMsg = await bot.SendMessage(
                chatId: chatId,
                text: Text,
                cancellationToken: ct);

            if (SaveToDb)
                BotConfig.Store?.Log(chatId, "out", nameof(QuestionNode), Text, null);

            if (DeleteAfter && DurationSeconds > 0)
            {
                _ = Task.Run(async () =>
                {
                    await Task.Delay(TimeSpan.FromSeconds(DurationSeconds));
                    try { await bot.DeleteMessage(chatId, questionMsg.MessageId, ct); } catch { }
                });
            }

            return new WaitForResponseResult(
                prompt: Text,
                onResponse: answer =>
                {
                    if (LogUsage)
                        Console.WriteLine($"[QuestionNode] чат {chatId}: ответ «{answer}»");

                    return Next;
                }
            );
        }
    }
}

namespace GeneratedBot
{
    internal abstract class NodeResult { }

    internal sealed class NextResult : NodeResult
    {
        internal INode? Next { get; }
        internal NextResult(INode? next) => Next = next;
    }

    internal sealed class DelayResult : NodeResult
    {
        internal TimeSpan Delay { get; }
        internal INode? Next { get; }
        internal DelayResult(TimeSpan delay, INode? next)
        {
            Delay = delay;
            Next = next;
        }
    }

    internal sealed class BranchResult : NodeResult
    {
        internal InlineKeyboardMarkup Markup { get; }
        internal Dictionary<string, INode?> Map { get; }
        internal BranchResult(
            InlineKeyboardMarkup markup,
            Dictionary<string, INode?> map)
        {
            Markup = markup;
            Map = map;
        }
    }

    internal sealed class WaitForResponseResult : NodeResult
    {
        internal string Prompt { get; }
        internal Func<string, INode?> OnResponse { get; }
        internal WaitForResponseResult(
            string prompt,
            Func<string, INode?> onResponse)
        {
            Prompt = prompt;
            OnResponse = onResponse;
        }
    }
}

namespace GeneratedBot
{
    internal static class BotConfig
    {
        public const string WebUrl = "http://0.0.0.0:8080";

        public static long? AdminChatId { get; set; }
        public static int BotId { get; set; }

        public static string DbPath { get; set; } =
            Environment.GetEnvironmentVariable("BOT_DB_PATH") ?? "/data/bot.db";

        public static BotStore? Store { get; set; }
    }
}

namespace GeneratedBot
{
    internal sealed class BotStore
    {
        private readonly string _connectionString;
        private readonly object _subLock = new();
        private readonly List<ChannelWriter<object>> _subs = new();

        public IDisposable Subscribe(ChannelWriter<object> writer)
        {
            lock (_subLock) { _subs.Add(writer); }
            return new Subscription(() => { lock (_subLock) _subs.Remove(writer); });
        }
        public void Unsubscribe(IDisposable sub) => sub.Dispose();

        private sealed class Subscription : IDisposable
        {
            private readonly Action _action;
            public Subscription(Action action) { _action = action; }
            public void Dispose() => _action();
        }

        public BotStore(string path)
        {
            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);

            _connectionString = new SqliteConnectionStringBuilder
            {
                DataSource = path,
                Mode = SqliteOpenMode.ReadWriteCreate
            }.ToString();
        }

        private SqliteConnection Open()
        {
            var conn = new SqliteConnection(_connectionString);
            conn.Open();
            return conn;
        }

        public void Init()
        {
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText = @"
                PRAGMA journal_mode = WAL;
                CREATE TABLE IF NOT EXISTS Events (
                    Id        INTEGER PRIMARY KEY AUTOINCREMENT,
                    ChatId    INTEGER NOT NULL,
                    Direction TEXT    NOT NULL,
                    NodeType  TEXT    NOT NULL,
                    Content   TEXT    NOT NULL,
                    Payload   TEXT    NULL,
                    Timestamp TEXT    NOT NULL
                );
                CREATE INDEX IF NOT EXISTS IX_Events_Timestamp ON Events (Timestamp);
                CREATE INDEX IF NOT EXISTS IX_Events_ChatId    ON Events (ChatId);";
            cmd.ExecuteNonQuery();
            Console.WriteLine("[Bot] хранилище готово");
        }

        public void Log(long chatId, string direction, string nodeType, string content, string? payload)
        {
            try
            {
                using var conn = Open();
                using var cmd = conn.CreateCommand();
                cmd.CommandText =
                    "INSERT INTO Events (ChatId, Direction, NodeType, Content, Payload, Timestamp) " +
                    "VALUES ($chat, $dir, $node, $content, $payload, $ts);";
                cmd.Parameters.AddWithValue("$chat", chatId);
                cmd.Parameters.AddWithValue("$dir", direction);
                cmd.Parameters.AddWithValue("$node", nodeType);
                cmd.Parameters.AddWithValue("$content", content ?? string.Empty);
                cmd.Parameters.AddWithValue("$payload", (object?)payload ?? DBNull.Value);
                cmd.Parameters.AddWithValue("$ts", DateTime.UtcNow.ToString("o"));
                cmd.ExecuteNonQuery();

                var evt = new
                {
                    id = (long?)null,
                    chatId,
                    direction,
                    nodeType,
                    content = content ?? string.Empty,
                    payload,
                    timestamp = DateTime.UtcNow.ToString("o")
                };
                lock (_subLock)
                {
                    foreach (var w in _subs.ToArray())
                        if (!w.TryWrite(evt)) { _subs.Remove(w); w.TryComplete(); }
                }
            }
            catch (Exception ex)
            {
                Console.WriteLine($"[Bot] не удалось записать событие: {ex.Message}");
            }
        }

        public IEnumerable<object> Recent(int limit)
        {
            var list = new List<object>();
            using var conn = Open();
            using var cmd = conn.CreateCommand();
            cmd.CommandText =
                "SELECT Id, ChatId, Direction, NodeType, Content, Payload, Timestamp " +
                "FROM Events ORDER BY Id DESC LIMIT $limit;";
            cmd.Parameters.AddWithValue("$limit", Math.Clamp(limit, 1, 1000));

            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                list.Add(new
                {
                    id = reader.GetInt64(0),
                    chatId = reader.GetInt64(1),
                    direction = reader.GetString(2),
                    nodeType = reader.GetString(3),
                    content = reader.GetString(4),
                    payload = reader.IsDBNull(5) ? null : reader.GetString(5),
                    timestamp = reader.GetString(6)
                });
            }
            return list;
        }

        public object Stats()
        {
            using var conn = Open();

            long Count(string sql)
            {
                using var cmd = conn.CreateCommand();
                cmd.CommandText = sql;
                var v = cmd.ExecuteScalar();
                return v is null or DBNull ? 0 : Convert.ToInt64(v);
            }

            var total = Count("SELECT COUNT(*) FROM Events;");
            var incoming = Count("SELECT COUNT(*) FROM Events WHERE Direction = 'in';");
            var outgoing = Count("SELECT COUNT(*) FROM Events WHERE Direction = 'out';");
            var users = Count("SELECT COUNT(DISTINCT ChatId) FROM Events WHERE ChatId <> 0;");
            var errors = Count("SELECT COUNT(*) FROM Events WHERE Direction = 'error';");
            var day = Count(
                "SELECT COUNT(*) FROM Events " +
                "WHERE Timestamp >= '" + DateTime.UtcNow.AddDays(-1).ToString("o") + "';");

            var byNode = new List<object>();
            using (var cmd = conn.CreateCommand())
            {
                cmd.CommandText =
                    "SELECT NodeType, COUNT(*) AS n FROM Events GROUP BY NodeType ORDER BY n DESC;";
                using var reader = cmd.ExecuteReader();
                while (reader.Read())
                    byNode.Add(new { nodeType = reader.GetString(0), count = reader.GetInt64(1) });
            }

            return new
            {
                botId = BotConfig.BotId,
                totalEvents = total,
                incoming,
                outgoing,
                uniqueUsers = users,
                errors,
                lastDay = day,
                startedAt = ProgramStart,
                byNode
            };
        }

        internal static readonly string ProgramStart = DateTime.UtcNow.ToString("o");
    }
}

namespace GeneratedBot
{
    internal static class Pages
    {
        public static string Dashboard() => @"<!DOCTYPE html>
<html lang=""ru"">
<head>
<meta charset=""utf-8"">
<meta name=""viewport"" content=""width=device-width, initial-scale=1"">
<title>Бот " + BotConfig.BotId + @" — статистика</title>
<style>
:root{--bg:#f4f5f7;--surface:#fff;--border:#dcdfe4;--text:#16191d;--muted:#555b64;--faint:#767d87;--accent:#2f5fd0;--in:#1a7f4f;--out:#2f5fd0;--err:#b3261e}
[data-theme=dark]{--bg:#121417;--surface:#191c21;--border:#2a2e35;--text:#e4e7eb;--muted:#a6adb8;--faint:#8c939e;--accent:#6d97f0;--in:#4fbf85;--out:#6d97f0;--err:#e8776e}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:14px/1.45 'IBM Plex Sans',-apple-system,'Segoe UI',Roboto,Arial,sans-serif}
header{display:flex;justify-content:space-between;align-items:center;height:48px;padding:0 20px;background:var(--surface);border-bottom:1px solid var(--border)}
h1{font-size:.95rem;font-weight:600;margin:0;letter-spacing:.04em}
button{font:inherit;font-size:.78rem;color:var(--muted);background:transparent;border:1px solid var(--border);border-radius:3px;padding:5px 9px;cursor:pointer}
button:hover{color:var(--text);border-color:var(--faint)}
main{padding:16px;display:flex;flex-direction:column;gap:14px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:12px 14px}
.card .k{font-size:.75rem;color:var(--faint);margin-bottom:4px}
.card .v{font-size:1.5rem;font-weight:600;font-variant-numeric:tabular-nums}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:4px;overflow:hidden}
.panel h2{font-size:.82rem;font-weight:600;color:var(--muted);margin:0;padding:10px 14px;border-bottom:1px solid var(--border)}
table{width:100%;border-collapse:collapse;font-size:.8rem}
th,td{text-align:left;padding:7px 14px;border-bottom:1px solid var(--border);vertical-align:top}
th{font-size:.72rem;font-weight:600;color:var(--faint);text-transform:uppercase;letter-spacing:.05em}
tr:last-child td{border-bottom:none}
td.n{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
td.c{max-width:520px;word-break:break-word}
.tag{display:inline-block;font-size:.72rem;padding:1px 6px;border-radius:2px;border:1px solid var(--border);color:var(--muted)}
.tag.in{color:var(--in);border-color:var(--in)}
.tag.out{color:var(--out);border-color:var(--out)}
.tag.err{color:var(--err);border-color:var(--err)}
.empty{padding:18px 14px;color:var(--faint);font-size:.82rem}
footer{padding:0 20px 20px;color:var(--faint);font-size:.75rem}
</style>
</head>
<body>
<header>
  <h1>БОТ #" + BotConfig.BotId + @"</h1>
  <button id=""t"" onclick=""toggle()"">Тема</button>
</header>
<main>
  <div class=""cards"" id=""cards""></div>
  <div class=""panel"">
    <h2>Срабатывания узлов</h2>
    <table id=""nodes""><tbody></tbody></table>
  </div>
  <div class=""panel"">
    <h2>Журнал событий</h2>
    <table>
      <thead><tr><th>Время</th><th>Чат</th><th>Тип</th><th>Узел</th><th>Содержание</th></tr></thead>
      <tbody id=""logs""></tbody>
    </table>
  </div>
</main>
<footer id=""foot""></footer>
<script>
function toggle(){var d=document.documentElement;var n=d.getAttribute('data-theme')==='dark'?'light':'dark';d.setAttribute('data-theme',n);try{localStorage.setItem('bot.theme',n)}catch(e){}}
try{var s=localStorage.getItem('bot.theme');if(s)document.documentElement.setAttribute('data-theme',s)}catch(e){}
function esc(v){return String(v==null?'':v).replace(/[&<>""']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','""':'&quot;',""'"":'&#39;'}[c]})}
function time(iso){try{return new Date(iso).toLocaleString()}catch(e){return iso}}
function render(s,logs){
  document.getElementById('cards').innerHTML=[
    ['Всего событий',s.totalEvents],['Сообщений от людей',s.incoming],
    ['Сообщений бота',s.outgoing],['Пользователей',s.uniqueUsers],
    ['Ошибок',s.errors],['За сутки',s.lastDay]
  ].map(function(c){return '<div class=""card""><div class=""k"">'+c[0]+'</div><div class=""v"">'+c[1]+'</div></div>'}).join('');
  var nb=document.querySelector('#nodes tbody');
  nb.innerHTML = (s.byNode&&s.byNode.length)
    ? s.byNode.map(function(n){return '<tr><td>'+esc(n.nodeType)+'</td><td class=""n"">'+n.count+'</td></tr>'}).join('')
    : '<tr><td colspan=""2"" class=""empty"">Пока нет данных</td></tr>';
  var lb=document.getElementById('logs');
  lb.innerHTML = logs.length
    ? logs.map(function(l){
        var cls = l.direction==='in'?'in':(l.direction==='error'?'err':'out');
        var label = l.direction==='in'?'вход':(l.direction==='error'?'ошибка':'выход');
        var text = l.payload ? (l.content? l.content+' — ':'')+l.payload : l.content;
        return '<tr><td class=""n"">'+esc(time(l.timestamp))+'</td><td class=""n"">'+l.chatId+'</td>'+
               '<td><span class=""tag '+cls+'"">'+label+'</span></td><td>'+esc(l.nodeType)+'</td>'+
               '<td class=""c"">'+esc(text)+'</td></tr>';
      }).join('')
    : '<tr><td colspan=""5"" class=""empty"">Событий пока нет</td></tr>';
  document.getElementById('foot').textContent='Запущен: '+time(s.startedAt)+' · обновлено '+new Date().toLocaleTimeString();
}
function load(){
  Promise.all([
    fetch('api/stats').then(function(r){return r.json()}),
    fetch('api/logs?limit=200').then(function(r){return r.json()})
  ]).then(function(d){render(d[0],d[1])}).catch(function(){});
}
var evSource = new EventSource('api/events');
evSource.onmessage=function(e){
  if(e.data&&e.data!='{}'){
    try{var evt=JSON.parse(e.data);
    if(evt.direction){
      var logsEl=document.getElementById('logs');
      var cls=evt.direction==='in'?'in':(evt.direction==='error'?'err':'out');
      var label=evt.direction==='in'?'вход':(evt.direction==='error'?'ошибка':'выход');
      var text=evt.payload?(evt.content?evt.content+' '+evt.payload:evt.payload):evt.content;
      var row=document.createElement('tr');
      row.innerHTML='<td class=n>'+time(evt.timestamp)+'</td><td class=n>'+evt.chatId+'</td><td><span class=tag '+cls+'>'+label+'</span></td><td>'+evt.nodeType+'</td><td class=c>'+esc(text)+'</td>';
      logsEl.insertBefore(row,logsEl.firstChild);
      while(logsEl.children.length>200)logsEl.removeChild(logsEl.lastChild);
    }}catch(e){}
  }
};
evSource.onerror=function(){};
load();
</script>
</body>
</html>";
    }
}
