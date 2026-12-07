using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BrainMemo.Content.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddQuestionSettingsJson : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "settings_json",
                table: "cnt_question",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "settings_json",
                table: "cnt_question");
        }
    }
}
