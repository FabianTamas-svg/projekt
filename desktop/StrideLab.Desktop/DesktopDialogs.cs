using System.Globalization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace StrideLab.Desktop;

internal sealed class WpfAdminLoginDialog : Window
{
    private readonly TextBox emailBox = CreateTextBox();
    private readonly PasswordBox passwordBox = new();
    private readonly TextBlock errorText = new();

    public string Email => emailBox.Text.Trim();
    public string Password => passwordBox.Password;

    public WpfAdminLoginDialog(Window owner)
    {
        Owner = owner;
        Title = "Adminisztrátori belépés";
        Width = 440;
        Height = 410;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = Brush("#F4F6FA");
        FontFamily = new FontFamily("Segoe UI");

        var root = new Grid { Margin = new Thickness(28) };
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

        var title = new TextBlock
        {
            Text = "Üdvözlünk újra",
            FontSize = 24,
            FontWeight = FontWeights.Bold,
            Foreground = Brush("#171A21"),
            Margin = new Thickness(0, 0, 0, 6)
        };
        Grid.SetRow(title, 0);
        root.Children.Add(title);

        var subtitle = new TextBlock
        {
            Text = "Az admin felület megnyitásához jelentkezz be.",
            FontSize = 13,
            Foreground = Brush("#747B8C"),
            Margin = new Thickness(0, 0, 0, 24)
        };
        Grid.SetRow(subtitle, 1);
        root.Children.Add(subtitle);

        var fields = new StackPanel();
        fields.Children.Add(CreateCaption("E-mail-cím"));
        fields.Children.Add(emailBox);
        fields.Children.Add(CreateCaption("Jelszó", 16));
        passwordBox.Padding = new Thickness(12, 9, 12, 9);
        passwordBox.FontSize = 13;
        passwordBox.BorderBrush = Brush("#E2E6ED");
        passwordBox.Background = Brushes.White;
        fields.Children.Add(passwordBox);
        Grid.SetRow(fields, 2);
        root.Children.Add(fields);

        errorText.Foreground = Brush("#B42318");
        errorText.FontSize = 12;
        errorText.TextWrapping = TextWrapping.Wrap;
        errorText.Margin = new Thickness(0, 10, 0, 0);
        Grid.SetRow(errorText, 3);
        root.Children.Add(errorText);

        var buttons = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Right,
            Margin = new Thickness(0, 18, 0, 0)
        };
        var cancel = CreateDialogButton("Mégse", false);
        cancel.Click += (_, _) => DialogResult = false;
        var login = CreateDialogButton("Belépés", true);
        login.Margin = new Thickness(8, 0, 0, 0);
        login.Click += (_, _) =>
        {
            if (string.IsNullOrWhiteSpace(Email) || string.IsNullOrWhiteSpace(Password))
            {
                errorText.Text = "Add meg az e-mail-címet és a jelszót.";
                return;
            }
            DialogResult = true;
        };
        buttons.Children.Add(cancel);
        buttons.Children.Add(login);
        Grid.SetRow(buttons, 4);
        root.Children.Add(buttons);

        Content = root;
        Loaded += (_, _) => emailBox.Focus();
        passwordBox.KeyDown += (_, e) =>
        {
            if (e.Key == System.Windows.Input.Key.Enter)
                login.RaiseEvent(new RoutedEventArgs(Button.ClickEvent));
        };
    }

    private static TextBlock CreateCaption(string text, double top = 0) => new()
    {
        Text = text,
        Foreground = Brush("#434A57"),
        FontWeight = FontWeights.SemiBold,
        FontSize = 12,
        Margin = new Thickness(0, top, 0, 7)
    };

    private static TextBox CreateTextBox() => new()
    {
        Padding = new Thickness(12, 9, 12, 9),
        FontSize = 13,
        BorderBrush = Brush("#E2E6ED"),
        Background = Brushes.White
    };

    internal static Button CreateDialogButton(string label, bool primary) => new()
    {
        Content = label,
        MinWidth = 94,
        Padding = new Thickness(16, 10, 16, 10),
        Background = primary ? Brush("#5B5FEF") : Brushes.White,
        Foreground = primary ? Brushes.White : Brush("#343A46"),
        BorderBrush = primary ? Brush("#5B5FEF") : Brush("#E2E6ED"),
        BorderThickness = new Thickness(1),
        FontWeight = FontWeights.SemiBold,
        Cursor = System.Windows.Input.Cursors.Hand
    };

    private static SolidColorBrush Brush(string color) => new((Color)ColorConverter.ConvertFromString(color));
}

internal sealed class WpfProductEditorDialog : Window
{
    private readonly TextBox nameBox = CreateTextBox();
    private readonly TextBox brandBox = CreateTextBox();
    private readonly TextBox categoryBox = CreateTextBox();
    private readonly TextBox genderBox = CreateTextBox();
    private readonly TextBox skuBox = CreateTextBox();
    private readonly TextBox stockBox = CreateTextBox();
    private readonly TextBox weightBox = CreateTextBox();
    private readonly TextBox dropBox = CreateTextBox();
    private readonly TextBox surfaceBox = CreateTextBox();
    private readonly TextBox cushioningBox = CreateTextBox();
    private readonly TextBox priceBox = CreateTextBox();
    private readonly TextBox oldPriceBox = CreateTextBox();
    private readonly TextBox imageBox = CreateTextBox();
    private readonly TextBox badgeBox = CreateTextBox();
    private readonly TextBox descriptionBox = CreateTextBox();
    private readonly TextBlock errorText = new();

    public ShoeInput? Result { get; private set; }

    public WpfProductEditorDialog(Window owner, Shoe? shoe = null)
    {
        Owner = owner;
        Title = shoe is null ? "Új termék" : "Termék szerkesztése";
        Width = 720;
        Height = 760;
        MinWidth = 620;
        MinHeight = 620;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = Brush("#F4F6FA");
        FontFamily = new FontFamily("Segoe UI");

        if (shoe is not null)
        {
            nameBox.Text = shoe.Name;
            brandBox.Text = shoe.Brand;
            categoryBox.Text = shoe.Category;
            genderBox.Text = shoe.Gender;
            skuBox.Text = shoe.Sku;
            stockBox.Text = shoe.Stock.ToString(CultureInfo.CurrentCulture);
            weightBox.Text = shoe.WeightG.ToString(CultureInfo.CurrentCulture);
            dropBox.Text = shoe.DropMm.ToString(CultureInfo.CurrentCulture);
            surfaceBox.Text = shoe.Surface;
            cushioningBox.Text = shoe.Cushioning;
            priceBox.Text = shoe.Price.ToString(CultureInfo.CurrentCulture);
            oldPriceBox.Text = shoe.OldPrice?.ToString(CultureInfo.CurrentCulture) ?? "";
            imageBox.Text = shoe.Image;
            badgeBox.Text = shoe.Badge;
            descriptionBox.Text = shoe.Description;
        }
        else
        {
            genderBox.Text = "Unisex";
            stockBox.Text = "15";
            weightBox.Text = "270";
            dropBox.Text = "8";
            surfaceBox.Text = "Aszfalt";
            cushioningBox.Text = "Kiegyensúlyozott";
            priceBox.Text = "1";
        }

        var root = new Grid { Margin = new Thickness(26) };
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
        root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

        var heading = new StackPanel { Margin = new Thickness(0, 0, 0, 18) };
        heading.Children.Add(new TextBlock
        {
            Text = shoe is null ? "Új termék felvétele" : "Termékadatok szerkesztése",
            FontSize = 23,
            FontWeight = FontWeights.Bold,
            Foreground = Brush("#171A21")
        });
        heading.Children.Add(new TextBlock
        {
            Text = "A csillaggal jelölt mezők kitöltése kötelező.",
            FontSize = 12,
            Foreground = Brush("#747B8C"),
            Margin = new Thickness(0, 5, 0, 0)
        });
        Grid.SetRow(heading, 0);
        root.Children.Add(heading);

        var form = new Grid { Margin = new Thickness(0, 0, 8, 0) };
        form.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(138) });
        form.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
        AddField(form, "Termék neve *", nameBox);
        AddField(form, "Márka *", brandBox);
        AddField(form, "Kategória *", categoryBox);
        AddField(form, "Célcsoport", genderBox);
        AddField(form, "SKU", skuBox);
        AddField(form, "Készlet (db)", stockBox);
        AddField(form, "Súly (g)", weightBox);
        AddField(form, "Drop (mm)", dropBox);
        AddField(form, "Felület", surfaceBox);
        AddField(form, "Csillapítás", cushioningBox);
        AddField(form, "Ár (Ft) *", priceBox);
        AddField(form, "Eredeti ár (Ft)", oldPriceBox);
        AddField(form, "Kép URL", imageBox);
        AddField(form, "Címke", badgeBox);
        AddField(form, "Leírás", descriptionBox, multiline: true);

        var scroll = new ScrollViewer
        {
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
            Content = form
        };
        Grid.SetRow(scroll, 1);
        root.Children.Add(scroll);

        errorText.Foreground = Brush("#B42318");
        errorText.FontSize = 12;
        errorText.TextWrapping = TextWrapping.Wrap;
        errorText.Margin = new Thickness(0, 10, 0, 0);
        Grid.SetRow(errorText, 2);
        root.Children.Add(errorText);

        var footer = new StackPanel
        {
            Orientation = Orientation.Horizontal,
            HorizontalAlignment = HorizontalAlignment.Right,
            Margin = new Thickness(0, 14, 0, 0)
        };
        var cancel = WpfAdminLoginDialog.CreateDialogButton("Mégse", false);
        cancel.Click += (_, _) => DialogResult = false;
        var save = WpfAdminLoginDialog.CreateDialogButton("Mentés", true);
        save.Margin = new Thickness(8, 0, 0, 0);
        save.Click += (_, _) => SaveProduct();
        footer.Children.Add(cancel);
        footer.Children.Add(save);
        Grid.SetRow(footer, 3);
        root.Children.Add(footer);

        Content = root;
        Loaded += (_, _) => nameBox.Focus();
    }

    private static void AddField(Grid grid, string caption, TextBox input, bool multiline = false)
    {
        var row = grid.RowDefinitions.Count;
        grid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(multiline ? 104 : 50) });
        var label = new TextBlock
        {
            Text = caption,
            FontSize = 12,
            FontWeight = FontWeights.SemiBold,
            Foreground = Brush("#434A57"),
            VerticalAlignment = VerticalAlignment.Center,
            Margin = new Thickness(0, 0, 12, 0)
        };
        Grid.SetRow(label, row);
        grid.Children.Add(label);
        input.Margin = new Thickness(0, 5, 0, 5);
        input.VerticalContentAlignment = multiline ? VerticalAlignment.Top : VerticalAlignment.Center;
        if (multiline)
        {
            input.AcceptsReturn = true;
            input.TextWrapping = TextWrapping.Wrap;
            input.Padding = new Thickness(10, 8, 10, 8);
            input.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
        }
        Grid.SetRow(input, row);
        Grid.SetColumn(input, 1);
        grid.Children.Add(input);
    }

    private void SaveProduct()
    {
        var name = nameBox.Text.Trim();
        var brand = brandBox.Text.Trim();
        var category = categoryBox.Text.Trim();
        if (name.Length == 0 || brand.Length == 0 || category.Length == 0)
        {
            errorText.Text = "A név, márka és kategória megadása kötelező.";
            return;
        }
        if (!TryDecimal(priceBox.Text, out var price) || price <= 0 || decimal.Truncate(price) != price)
        {
            errorText.Text = "Az ár pozitív, egész forintösszeg legyen.";
            return;
        }
        decimal? oldPrice = null;
        if (!string.IsNullOrWhiteSpace(oldPriceBox.Text))
        {
            if (!TryDecimal(oldPriceBox.Text, out var parsedOldPrice) ||
                parsedOldPrice <= price ||
                decimal.Truncate(parsedOldPrice) != parsedOldPrice)
            {
                errorText.Text = "Az eredeti árnak magasabbnak kell lennie az aktuális árnál.";
                return;
            }
            oldPrice = parsedOldPrice;
        }
        if (!int.TryParse(stockBox.Text, NumberStyles.Integer, CultureInfo.CurrentCulture, out var stock) || stock < 0 ||
            !int.TryParse(weightBox.Text, NumberStyles.Integer, CultureInfo.CurrentCulture, out var weight) || weight <= 0 ||
            !int.TryParse(dropBox.Text, NumberStyles.Integer, CultureInfo.CurrentCulture, out var drop) || drop is < 0 or > 30)
        {
            errorText.Text = "A készlet legyen legalább 0, a súly pozitív, a drop pedig 0 és 30 közötti egész szám.";
            return;
        }
        var image = imageBox.Text.Trim();
        if (image.Length > 0 && (!Uri.TryCreate(image, UriKind.Absolute, out var imageUri) ||
                                (imageUri.Scheme != Uri.UriSchemeHttp && imageUri.Scheme != Uri.UriSchemeHttps)))
        {
            errorText.Text = "A kép URL-je érvényes HTTP vagy HTTPS cím legyen.";
            return;
        }

        Result = new ShoeInput(
            name,
            brand,
            category,
            genderBox.Text.Trim(),
            descriptionBox.Text.Trim(),
            price,
            oldPrice,
            image,
            skuBox.Text.Trim(),
            stock,
            string.IsNullOrWhiteSpace(surfaceBox.Text) ? "Aszfalt" : surfaceBox.Text.Trim(),
            weight,
            drop,
            string.IsNullOrWhiteSpace(cushioningBox.Text) ? "Kiegyensúlyozott" : cushioningBox.Text.Trim(),
            badgeBox.Text.Trim());
        DialogResult = true;
    }

    private static bool TryDecimal(string value, out decimal result) =>
        decimal.TryParse(value, NumberStyles.Number, CultureInfo.CurrentCulture, out result) ||
        decimal.TryParse(value, NumberStyles.Number, CultureInfo.InvariantCulture, out result);

    private static TextBox CreateTextBox() => new()
    {
        Padding = new Thickness(10, 8, 10, 8),
        FontSize = 12,
        BorderBrush = Brush("#E2E6ED"),
        Background = Brushes.White
    };

    private static SolidColorBrush Brush(string color) => new((Color)ColorConverter.ConvertFromString(color));
}
