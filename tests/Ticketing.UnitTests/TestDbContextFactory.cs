using Microsoft.EntityFrameworkCore;
using Ticketing.Persistence.Context;

namespace Ticketing.UnitTests;

internal static class TestDbContextFactory
{
    public static AppDbContext Create()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(databaseName: $"TicketingUnitTest_{Guid.NewGuid():N}")
            .Options;

        return new AppDbContext(options);
    }
}
