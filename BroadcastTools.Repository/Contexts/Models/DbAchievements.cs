using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbAchievements
    {
        public int Id { get; set; }
    }
}