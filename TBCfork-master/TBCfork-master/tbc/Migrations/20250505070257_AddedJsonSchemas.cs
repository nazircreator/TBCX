using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace tbc.Migrations
{
    public partial class AddedJsonSchemas : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "BotInstances",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Name",
                table: "BotInstances");
        }
    }
}
