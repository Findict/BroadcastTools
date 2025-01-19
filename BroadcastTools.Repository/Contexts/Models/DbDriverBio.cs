using Microsoft.EntityFrameworkCore;

namespace BroadcastTools.Repository.Contexts.Models
{
    [PrimaryKey("Id")]
    internal class DbDriverBio
    {
        public int Id { get; set; }
    }
}