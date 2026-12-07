using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.SpaServices.ReactDevelopmentServer;
using Microsoft.EntityFrameworkCore;
using tbc.Data;
using tbc.Services;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
Console.WriteLine("Запуск...");
builder.Services.AddResponseCompression(options =>
{
    options.MimeTypes = ResponseCompressionDefaults.MimeTypes
            .Except(new[] { "text/html" });
    options.EnableForHttps = true;
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default")));

builder.Services.AddControllers();
builder.Services.AddSingleton<IDockerBotBuilder, DockerBotBuilder>();
builder.Services.AddSingleton<IContainerService, ContainerService>();
builder.Services.AddScoped<IBotService, BotService>();

builder.WebHost.UseUrls("http://0.0.0.0:80");

builder.Services.AddSpaStaticFiles(options =>
{
    options.RootPath = "clientapp/build";
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

    var maxAttempts = 30;
    for (int attempt = 1; attempt <= maxAttempts; attempt++)
    {
        try
        {
            await db.Database.OpenConnectionAsync();
            await db.Database.CloseConnectionAsync();
            break;
        }
        catch (Exception ex) when (ex is NpgsqlException
                                   or InvalidOperationException
                                   or TimeoutException)
        {
            if (attempt == maxAttempts) throw;
            Console.WriteLine($"[Startup] База данных ещё не готова (попытка {attempt}/{maxAttempts}): {ex.Message}");
            await Task.Delay(TimeSpan.FromSeconds(2));
        }
    }

    var lockKey = 8142142L;
    await db.Database.OpenConnectionAsync();
    try
    {
        await db.Database.ExecuteSqlRawAsync($"SELECT pg_advisory_lock({lockKey});");
        await db.Database.MigrateAsync();
    }
    finally
    {
        try { await db.Database.ExecuteSqlRawAsync($"SELECT pg_advisory_unlock({lockKey});"); } catch {  }
        await db.Database.CloseConnectionAsync();
    }

}

app.UseStaticFiles();
app.UseSpaStaticFiles();

app.UseRouting();


app.UseEndpoints(endpoints =>
{
    endpoints.MapControllers();
});

Console.WriteLine("Запуск завершён");
app.Run();
