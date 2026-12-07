namespace tbc.Models.DTO
{
    /// <summary>Полная версия — только для GET по ID (не для списка).</summary>
    public record BotDto(
        int Id,
        string Name,
        string? TelegramToken,
        string? AdminId,
        string? ContainerId,
        int? Port,
        string Status,
        DateTime CreatedAt
    );

    /// <summary>Для списка /api/bots — без токена.</summary>
    public record BotListDto(
        int Id,
        string Name,
        string? AdminId,
        string? ContainerId,
        int? Port,
        string Status,
        DateTime CreatedAt
    );
}
