using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BrainMemo.Content.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddQuizAllowReviewAndExceptionReason : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "allow_review",
                table: "cnt_quiz_config",
                type: "tinyint(1)",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<string>(
                name: "reason",
                table: "cnt_quiz_exception",
                type: "varchar(200)",
                maxLength: 200,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "allow_review",
                table: "cnt_quiz_config");

            migrationBuilder.DropColumn(
                name: "reason",
                table: "cnt_quiz_exception");
        }
    }
}
