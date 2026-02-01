using QuestPDF.Fluent;
using QuestPDF.Infrastructure;

namespace BroadcastTools.RaceInfo.Extensions
{
    public static class QuestPdfExtensions
    {
        public static void AddUnconstrainedItem(this ColumnDescriptor column, Func<IContainer, TextBlockDescriptor> itemFunc, int width, int height, int translateX = 0, int translateY = 0)
        {
            column.Item()
                .Unconstrained()
                .Width(width)
                .Height(height)
                .TranslateX(translateX)
                .TranslateY(translateY)
                .Row(r => itemFunc(r.RelativeItem()));
        }
    }
}
