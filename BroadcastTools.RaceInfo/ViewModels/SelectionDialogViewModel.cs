namespace BroadcastTools.RaceInfo.ViewModels;

public class SelectionDialogViewModel
{
    public int Key { get; set; }

    public string DisplayValue { get; set; }

    // Select boxes that can be typed in show this.
    public override string ToString() => DisplayValue;
}