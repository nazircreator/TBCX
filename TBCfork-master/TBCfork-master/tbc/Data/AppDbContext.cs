using Microsoft.EntityFrameworkCore;
using tbc.Models.Entities;

namespace tbc.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options)
            : base(options)
        { }

        public DbSet<BotInstance> BotInstances { get; set; } = null!;
        public DbSet<BotSchema> BotSchemas { get; set; } = null!;

        protected override void OnModelCreating(ModelBuilder mb)
        {
            mb.Entity<BotSchema>(b =>
            {
                b.Property(x => x.Content)
                 .HasColumnType("jsonb");

                b.Property(x => x.CreatedAt)
                 .HasDefaultValueSql("NOW()");

                b.HasOne(x => x.BotInstance)
                 .WithMany(bi => bi.Schemas)
                 .HasForeignKey(x => x.BotInstanceId)
                 .OnDelete(DeleteBehavior.Cascade);
            });
        }
    }
}
