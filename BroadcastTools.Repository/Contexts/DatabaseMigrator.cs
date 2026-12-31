using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts;

public static class DatabaseMigrator
{
    /// <summary>
    /// Brings the database up to date. An existing database is first copied to a "Backups" folder next to it.
    /// </summary>
    /// <returns>The names of the migrations that were applied.</returns>
    public static IReadOnlyList<string> BackUpAndMigrate(DriverInfoDbContext dbContext)
    {
        var pending = dbContext.Database.GetPendingMigrations().ToList();

        if (pending.Count == 0) return pending;

        // Without earlier migrations the database is new, so there is nothing to lose yet.
        // If the backup fails the exception stops the migration, which is what we want.
        if (dbContext.Database.GetAppliedMigrations().Any()) BackUp((SqliteConnection)dbContext.Database.GetDbConnection());

        dbContext.Database.Migrate();

        return pending;
    }

    internal static string GetPath(SqliteConnection connection) => Path.GetFullPath(new SqliteConnectionStringBuilder(connection.ConnectionString).DataSource);

    /// <returns>The path of the backup.</returns>
    internal static string BackUp(SqliteConnection connection)
    {
        var path = GetPath(connection);
        var folder = Path.Combine(Path.GetDirectoryName(path)!, "Backups");
        var backupPath = Path.Combine(folder, $"{Path.GetFileNameWithoutExtension(path)}-{DateTime.Now:yyyyMMdd-HHmmss}.db");

        Directory.CreateDirectory(folder);

        using var backup = new SqliteConnection(new SqliteConnectionStringBuilder { DataSource = backupPath, Pooling = false }.ConnectionString);

        var wasClosed = connection.State == System.Data.ConnectionState.Closed;
        if (wasClosed) connection.Open();

        connection.BackupDatabase(backup);

        if (wasClosed) connection.Close();

        return backupPath;
    }
}
