using System;
using System.Collections.Generic;

namespace tbc.Models.Entities
{
    public class BotInstance
    {
        public int Id { get; set; }
        public string Name { get; set; } = null!;
        public string? ContainerId { get; set; } = null!;
        public string Token { get; set; } = null!;
        public string AdminId { get; set; } = null!;
        public string Status { get; set; } = null!;
        public DateTime CreatedAt { get; set; }

        public int? Port { get; set; }

        public ICollection<BotSchema> Schemas { get; set; } = new List<BotSchema>();
    }
}
