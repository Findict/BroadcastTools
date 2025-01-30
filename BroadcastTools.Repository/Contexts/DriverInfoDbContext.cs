using BroadcastTools.Repository.Contexts.Models;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts
{
    public class DriverInfoDbContext : DbContext
    {
        public DriverInfoDbContext(DbContextOptions options) : base(options) { }

        internal DbSet<DbDriver> Drivers { get; set; }

        internal DbSet<DbAchievements> Achievements { get; set; }

        internal DbSet<DbDriverBio> DriverBios { get; set; }

        internal DbSet<DbRace> Races { get; set; }

        internal DbSet<DbScoring> Scoring { get; set; }

        internal DbSet<DbDriverResult> DriverResults { get; set; }

        internal DbSet<DbTeam> Teams { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<DbDriver>(entity =>
            {
                entity.HasOne(d => d.Team)
                      .WithMany(t => t.Drivers)
                      .HasForeignKey(d => d.TeamId);

                entity.HasMany(d => d.Results)
                      .WithOne(r => r.Driver)
                      .HasForeignKey(r => r.DriverId);
            });
        }
    }
}