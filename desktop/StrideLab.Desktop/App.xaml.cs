using System.Windows;

namespace StrideLab.Desktop;

public partial class App : Application
{
    public static bool IsDarkMode { get; private set; }

    public static void ApplyTheme(bool dark)
    {
        IsDarkMode = dark;
        var dictUri = new Uri(dark ? "Themes/DarkTheme.xaml" : "Themes/LightTheme.xaml", UriKind.Relative);
        var nextDict = new ResourceDictionary { Source = dictUri };

        var merged = Current.Resources.MergedDictionaries;
        if (merged.Count > 0)
            merged[0] = nextDict;
        else
            merged.Add(nextDict);
    }
}
