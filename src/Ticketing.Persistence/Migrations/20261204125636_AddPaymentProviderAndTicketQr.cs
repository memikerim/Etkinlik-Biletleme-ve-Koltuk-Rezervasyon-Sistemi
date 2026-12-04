using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Ticketing.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddPaymentProviderAndTicketQr : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "ix_tickets_session_id_seat_id",
                table: "tickets");

            migrationBuilder.DropIndex(
                name: "ix_payments_user_id",
                table: "payments");

            migrationBuilder.AddColumn<string>(
                name: "qr_code",
                table: "tickets",
                type: "character varying(128)",
                maxLength: 128,
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ticket_type_id",
                table: "tickets",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "currency",
                table: "payments",
                type: "character varying(10)",
                maxLength: 10,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "failure_reason",
                table: "payments",
                type: "character varying(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "idempotency_key",
                table: "payments",
                type: "character varying(100)",
                maxLength: 100,
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "paid_at",
                table: "payments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "provider_name",
                table: "payments",
                type: "character varying(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTime>(
                name: "refunded_at",
                table: "payments",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "ix_tickets_qr_code",
                table: "tickets",
                column: "qr_code",
                unique: true,
                filter: "qr_code IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "ix_tickets_session_id_seat_id",
                table: "tickets",
                columns: new[] { "session_id", "seat_id" },
                unique: true,
                filter: "status IN ('Active', 'Used')");

            migrationBuilder.CreateIndex(
                name: "ix_tickets_ticket_type_id",
                table: "tickets",
                column: "ticket_type_id");

            migrationBuilder.CreateIndex(
                name: "ix_payments_user_id_idempotency_key",
                table: "payments",
                columns: new[] { "user_id", "idempotency_key" },
                unique: true,
                filter: "idempotency_key IS NOT NULL");

            migrationBuilder.AddForeignKey(
                name: "fk_tickets_ticket_types_ticket_type_id",
                table: "tickets",
                column: "ticket_type_id",
                principalTable: "TicketTypes",
                principalColumn: "id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "fk_tickets_ticket_types_ticket_type_id",
                table: "tickets");

            migrationBuilder.DropIndex(
                name: "ix_tickets_qr_code",
                table: "tickets");

            migrationBuilder.DropIndex(
                name: "ix_tickets_session_id_seat_id",
                table: "tickets");

            migrationBuilder.DropIndex(
                name: "ix_tickets_ticket_type_id",
                table: "tickets");

            migrationBuilder.DropIndex(
                name: "ix_payments_user_id_idempotency_key",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "qr_code",
                table: "tickets");

            migrationBuilder.DropColumn(
                name: "ticket_type_id",
                table: "tickets");

            migrationBuilder.DropColumn(
                name: "currency",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "failure_reason",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "idempotency_key",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "paid_at",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "provider_name",
                table: "payments");

            migrationBuilder.DropColumn(
                name: "refunded_at",
                table: "payments");

            migrationBuilder.CreateIndex(
                name: "ix_tickets_session_id_seat_id",
                table: "tickets",
                columns: new[] { "session_id", "seat_id" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "ix_payments_user_id",
                table: "payments",
                column: "user_id");
        }
    }
}
