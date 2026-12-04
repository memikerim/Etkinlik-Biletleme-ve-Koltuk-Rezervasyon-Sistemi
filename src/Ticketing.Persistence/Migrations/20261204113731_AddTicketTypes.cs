using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ticketing.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddTicketTypes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ticket_type_id",
                table: "reservation_items",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "TicketTypes",
                columns: table => new
                {
                    id = table.Column<Guid>(type: "uuid", nullable: false),
                    session_id = table.Column<Guid>(type: "uuid", nullable: false),
                    name = table.Column<string>(type: "character varying(150)", maxLength: 150, nullable: false),
                    seat_category = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    price = table.Column<decimal>(type: "numeric(18,2)", precision: 18, scale: 2, nullable: false),
                    quota = table.Column<int>(type: "integer", nullable: false),
                    sale_start = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    sale_end = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    is_active = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    updated_at = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("pk_ticket_types", x => x.id);
                    table.ForeignKey(
                        name: "fk_ticket_types_event_sessions_session_id",
                        column: x => x.session_id,
                        principalTable: "event_sessions",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "ix_reservation_items_ticket_type_id",
                table: "reservation_items",
                column: "ticket_type_id");

            migrationBuilder.CreateIndex(
                name: "ix_ticket_types_session_id_name",
                table: "TicketTypes",
                columns: new[] { "session_id", "name" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "fk_reservation_items_ticket_types_ticket_type_id",
                table: "reservation_items",
                column: "ticket_type_id",
                principalTable: "TicketTypes",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_reservation_items_ticket_types_ticket_type_id",
                table: "reservation_items");

            migrationBuilder.DropTable(
                name: "TicketTypes");

            migrationBuilder.DropIndex(
                name: "ix_reservation_items_ticket_type_id",
                table: "reservation_items");

            migrationBuilder.DropColumn(
                name: "ticket_type_id",
                table: "reservation_items");
        }
    }
}
