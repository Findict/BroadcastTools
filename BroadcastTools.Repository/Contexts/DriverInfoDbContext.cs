using BroadcastTools.Repository.Contexts.Models;
using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts
{
    public class DriverInfoDbContext : DbContext
    {
        public DriverInfoDbContext(DbContextOptions options) : base(options) { }

        internal DbSet<DbDriver> Drivers { get; set; }

        internal DbSet<DbDriverGameName> DriverGameNames { get; set; }

        internal DbSet<DbRace> Races { get; set; }

        internal DbSet<DbScoring> Scoring { get; set; }
        
        internal DbSet<DbScoringTable> ScoringTables { get; set; }

        internal DbSet<DbDriverResult> DriverResults { get; set; }

        internal DbSet<DbTeam> Teams { get; set; }

        internal DbSet<DbLogo> Logos { get; set; }

        internal DbSet<DbSeries> Series { get; set; }
        
        

        internal DbSet<DbSeriesEntry> SeriesEntry { get; set; }

        /// <summary>
        /// A browser tab uses the same context for as long as it is open. Forgetting everything after a save makes sure
        /// it doesn't keep working with outdated data, or keep retrying a change that failed.
        /// </summary>
        public override async Task<int> SaveChangesAsync(bool acceptAllChangesOnSuccess, CancellationToken cancellationToken = default)
        {
            try
            {
                return await base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
            }
            finally
            {
                ChangeTracker.Clear();
            }
        }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<DbDriver>(entity =>
            {
                entity.HasMany(d => d.Results)
                    .WithOne(r => r.Driver)
                    .HasForeignKey(r => r.DriverId);
            });

            modelBuilder.Entity<DbDriverGameName>(entity =>
            {
                entity.HasOne(n => n.Driver)
                    .WithMany(d => d.GameNames)
                    .HasForeignKey(n => n.DriverId);

                // Names are compared without looking at capitals, everywhere.
                entity.Property(n => n.Name).UseCollation("NOCASE");
                entity.HasIndex(n => n.Name).IsUnique();
            });

            modelBuilder.Entity<DbSeries>(entity =>
            {
                entity.HasMany(s => s.Entries)
                    .WithOne(e => e.Series)
                    .HasForeignKey(s => s.SeriesId);
                
                entity.HasMany(s => s.Races)
                    .WithOne(r => r.Series)
                    .HasForeignKey(s => s.SeriesId);

                entity.HasOne(s => s.Logo)
                    .WithMany(l => l.Series)
                    .HasForeignKey(s => s.LogoId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            modelBuilder.Entity<DbDriverResult>(entity =>
            {
                entity.HasOne(r => r.Driver)
                    .WithMany(e => e.Results)
                    .HasForeignKey(r => r.DriverId);
                
                entity.HasOne(r => r.Race)
                    .WithMany(r => r.Results)
                    .HasForeignKey(r => r.RaceId);
                
                entity.HasOne(r => r.Team)
                    .WithMany(t => t.DriverResults)
                    .HasForeignKey(r => r.TeamId);
            });

            modelBuilder.Entity<DbSeriesEntry>(entity =>
            {
                entity.HasOne(s => s.Series)
                    .WithMany(s => s.Entries)
                    .HasForeignKey(s => s.SeriesId);
                
                entity.HasOne(s => s.Team)
                    .WithMany(s => s.Entries)
                    .HasForeignKey(s => s.TeamId);
                
                entity.HasOne(s => s.Driver)
                    .WithMany(s => s.Entries)
                    .HasForeignKey(s => s.DriverId);
            });

            modelBuilder.Entity<DbRace>(entity =>
            {
                entity.HasOne(r => r.ScoringTable)
                    .WithMany(s => s.Races)
                    .HasForeignKey(r => r.ScoringTableId);
            });

            modelBuilder.Entity<DbTeam>(entity =>
            {
                entity.HasOne(t => t.Series)
                    .WithMany(s => s.Teams)
                    .HasForeignKey(t => t.SeriesId);

                entity.HasOne(t => t.CarSpec)
                    .WithMany(s => s.Teams)
                    .HasForeignKey(t => t.CarSpecId);

                entity.HasOne(t => t.Logo)
                    .WithMany(l => l.Teams)
                    .HasForeignKey(t => t.LogoId)
                    .OnDelete(DeleteBehavior.SetNull);
            });

            modelBuilder.Entity<DbLogo>(entity =>
            {
                entity.HasOne(l => l.Image)
                    .WithOne()
                    .HasForeignKey<DbLogoImage>(i => i.LogoId);

                entity.Navigation(l => l.Image).IsRequired();
            });

            modelBuilder.Entity<DbLogoImage>(entity =>
            {
                entity.ToTable(nameof(Logos));
                entity.Property(i => i.LogoId).HasColumnName(nameof(DbLogo.Id));
                entity.Property(i => i.Data).HasColumnName(nameof(DbLogo.Image));
            });
            
            modelBuilder.Entity<DbScoring>(entity =>
            {
                entity.HasOne(s => s.ScoringTable)
                    .WithMany(t => t.Scorings)
                    .HasForeignKey(t => t.TableId);
            });
        }
    }
}