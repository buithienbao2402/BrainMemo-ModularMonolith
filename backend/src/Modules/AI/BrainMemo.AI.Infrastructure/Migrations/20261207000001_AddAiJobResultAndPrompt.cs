using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BrainMemo.AI.Infrastructure.Migrations
{
    public partial class AddAiJobResultAndPrompt : Migration
    {
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "result_json",
                table: "ai_generation_job",
                type: "mediumtext",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "model_name",
                table: "ai_generation_job",
                type: "varchar(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "duration_ms",
                table: "ai_generation_job",
                type: "int",
                nullable: true);
        }

        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(name: "result_json", table: "ai_generation_job");
            migrationBuilder.DropColumn(name: "model_name", table: "ai_generation_job");
            migrationBuilder.DropColumn(name: "duration_ms", table: "ai_generation_job");
        }
    }
}
