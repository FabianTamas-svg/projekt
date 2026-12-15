using System.Globalization;
using System.IO;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

namespace StrideLab.Desktop;

public partial class MainWindow : Window
{
    private static readonly HttpClient ImageClient = new()
    {
        BaseAddress = new Uri("http://localhost:3000/"),
        Timeout = TimeSpan.FromSeconds(10)
    };

    private readonly ShoeApiClient apiClient = new();
    private readonly Dictionary<string, byte[]> imageCache = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, BitmapImage> thumbnailCache = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<DesktopCartItem> cart = [];
    private List<Shoe> allShoes = [];
    private List<OrderRecord> allOrders = [];
    private List<InquiryRecord> allInquiries = [];
    private int imageRequest;
    private int activeTabIndex;
    private bool isInitialized;

    public MainWindow()
    {
        InitializeComponent();

        SortBox.ItemsSource = new[] { "Alapértelmezett", "Ár: növekvő", "Ár: csökkenő", "Értékelés szerint", "Név (A–Z)" };
        SortBox.SelectedIndex = 0;

        FinderGoalBox.ItemsSource = new[] { "Mindennapi 5–10 km", "Félmaraton / Maraton", "Gyors tempó / Verseny" };
        FinderGoalBox.SelectedIndex = 0;
        FinderFeelBox.ItemsSource = new[] { "Kiegyensúlyozott", "Maximális csillapítás", "Extra stabilitás" };
        FinderFeelBox.SelectedIndex = 0;
        FinderBudgetBox.ItemsSource = new[] { "Bármilyen árkeret", "35 000 Ft alatt", "35 000 – 45 000 Ft", "45 000 Ft felett" };
        FinderBudgetBox.SelectedIndex = 0;

        OrderStatusBox.ItemsSource = new[] { "Új", "Feldolgozás alatt", "Kiszállítás alatt", "Teljesítve", "Törölve" };
        OrderStatusBox.SelectedIndex = 1;

        InquiryStatusBox.ItemsSource = new[] { "Új", "Folyamatban", "Megválaszolva" };
        InquiryStatusBox.SelectedIndex = 2;

        PreviewKeyDown += MainWindow_PreviewKeyDown;
        isInitialized = true;
        Loaded += async (_, _) => await LoadAllDataAsync();
    }

    private void MainWindow_PreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.F && Keyboard.Modifiers == ModifierKeys.Control)
        {
            SearchBox.Focus();
            SearchBox.SelectAll();
            e.Handled = true;
        }
        else if (e.Key == Key.N && Keyboard.Modifiers == ModifierKeys.Control && apiClient.CurrentUser?.Role == "admin")
        {
            _ = AddProductAsync();
            e.Handled = true;
        }
        else if (e.Key == Key.F5)
        {
            _ = LoadAllDataAsync();
            e.Handled = true;
        }
    }

    // ───────────────────────── Adatbetöltés ─────────────────────────

    private async Task LoadAllDataAsync()
    {
        try
        {
            SetStatus("Adatok betöltése…");
            allShoes = await apiClient.GetShoesAsync();
            await apiClient.GetCurrentUserAsync();
            PopulateBrandFilter();
            RenderProducts();
            UpdateAdminState();

            if (apiClient.CurrentUser?.Role == "admin")
                await LoadAdminBackofficeAsync();
            else
                UpdateCatalogKpis();

            if (activeTabIndex == 1) RenderFinderResults();
            _ = PreloadThumbnailsAsync();
            SetStatus($"{allShoes.Count} termék betöltve • Frissítve: {DateTime.Now:HH:mm:ss}");
        }
        catch (HttpRequestException)
        {
            SetStatus("A backend nem érhető el. Indítsd el az npm start paranccsal, majd kattints a Frissítésre.", true);
        }
        catch (Exception ex)
        {
            SetStatus($"Nem sikerült betölteni az adatokat: {ex.Message}", true);
        }
    }

    private async Task PreloadThumbnailsAsync()
    {
        foreach (var shoe in allShoes)
        {
            if (string.IsNullOrWhiteSpace(shoe.Image) || thumbnailCache.ContainsKey(shoe.Image)) continue;
            try
            {
                if (!imageCache.TryGetValue(shoe.Image, out var bytes))
                {
                    bytes = await ImageClient.GetByteArrayAsync(shoe.Image);
                    imageCache[shoe.Image] = bytes;
                }
                thumbnailCache[shoe.Image] = CreateBitmap(bytes, 120);
                RenderProducts();
            }
            catch
            {
                // Ignore image load failure
            }
        }
    }

    private static BitmapImage CreateBitmap(byte[] bytes, int decodeWidth = 0)
    {
        var bmp = new BitmapImage();
        bmp.BeginInit();
        bmp.CacheOption = BitmapCacheOption.OnLoad;
        if (decodeWidth > 0) bmp.DecodePixelWidth = decodeWidth;
        bmp.StreamSource = new MemoryStream(bytes);
        bmp.EndInit();
        bmp.Freeze();
        return bmp;
    }

    private void PopulateBrandFilter()
    {
        var previous = BrandFilterBox.SelectedItem?.ToString();
        var brands = allShoes.Select(s => s.Brand).Where(b => !string.IsNullOrWhiteSpace(b)).Distinct().OrderBy(b => b).ToList();
        var items = new List<string> { "Minden márka" };
        items.AddRange(brands);
        BrandFilterBox.ItemsSource = items;
        BrandFilterBox.SelectedIndex = previous is not null && items.Contains(previous) ? items.IndexOf(previous) : 0;
    }

    private void RenderProducts()
    {
        if (!isInitialized) return;
        var query = SearchBox.Text.Trim();
        var selectedBrand = BrandFilterBox.SelectedIndex > 0 ? BrandFilterBox.SelectedItem?.ToString() : null;
        var previousId = (ProductsList.SelectedItem as ShoeItemView)?.Shoe.Id.ToString();

        var filtered = allShoes
            .Where(s => query.Length == 0
                || s.Name.Contains(query, StringComparison.CurrentCultureIgnoreCase)
                || s.Brand.Contains(query, StringComparison.CurrentCultureIgnoreCase)
                || s.Category.Contains(query, StringComparison.CurrentCultureIgnoreCase)
                || s.Sku.Contains(query, StringComparison.CurrentCultureIgnoreCase))
            .Where(s => selectedBrand is null || string.Equals(s.Brand, selectedBrand, StringComparison.CurrentCultureIgnoreCase))
            .Where(s => SaleOnlyCheck.IsChecked != true || (s.OldPrice.HasValue && s.OldPrice.Value > s.Price));

        IEnumerable<Shoe> sorted = SortBox.SelectedIndex switch
        {
            1 => filtered.OrderBy(s => s.Price),
            2 => filtered.OrderByDescending(s => s.Price),
            3 => filtered.OrderByDescending(s => s.Rating),
            4 => filtered.OrderBy(s => s.Name, StringComparer.CurrentCultureIgnoreCase),
            _ => filtered
        };

        var list = sorted.Select(s => new ShoeItemView(s, thumbnailCache.GetValueOrDefault(s.Image))).ToList();
        ProductsList.ItemsSource = list;

        CountLabel.Text = $"{list.Count} modell";
        if (list.Count == 0)
        {
            CountDetail.Text = string.Empty;
            EmptyListLabel.Visibility = Visibility.Visible;
        }
        else
        {
            EmptyListLabel.Visibility = Visibility.Collapsed;
            var onSale = list.Count(x => x.IsOnSale);
            var lowStock = list.Count(x => x.Shoe.Stock <= 5);
            var avg = list.Average(x => x.Shoe.Price);
            CountDetail.Text = (onSale > 0 ? $"{onSale} akciós • " : "")
                + (lowStock > 0 ? $"{lowStock} alacsony készlet • " : "")
                + $"átlagár {avg:N0} Ft";

            var keep = previousId is null ? null : list.FirstOrDefault(x => x.Shoe.Id.ToString() == previousId);
            ProductsList.SelectedItem = keep ?? list[0];
        }
    }

    private void ShowSelectedShoe()
    {
        var view = ProductsList.SelectedItem as ShoeItemView;
        if (view is null)
        {
            DetailPanel.Visibility = Visibility.Collapsed;
            return;
        }
        DetailPanel.Visibility = Visibility.Visible;
        var shoe = view.Shoe;

        DetailTitle.Text = shoe.Name;
        var skuPart = string.IsNullOrWhiteSpace(shoe.Sku) ? "" : $" • {shoe.Sku}";
        DetailMeta.Text = $"{shoe.Brand} • {shoe.Category} • ★ {shoe.Rating:0.0} ({shoe.ReviewCount}){skuPart}";
        SpecWeight.Text = $"{shoe.WeightG} g";
        SpecDrop.Text = $"{shoe.DropMm} mm";
        SpecSurface.Text = shoe.Surface;
        SpecStock.Text = shoe.Stock <= 0 ? "Elfogyott" : $"{shoe.Stock} db";

        DetailPrice.Text = view.PriceText;
        DetailPrice.SetResourceReference(TextBlock.ForegroundProperty, view.IsOnSale ? "SaleRed" : "TextPrimary");
        DetailOldPrice.Text = view.OldPriceText;
        DetailOldPrice.Visibility = view.IsOnSale ? Visibility.Visible : Visibility.Collapsed;
        SaleBadgeText.Text = view.DiscountBadge;
        SaleBadge.Visibility = view.IsOnSale ? Visibility.Visible : Visibility.Collapsed;

        var sizes = shoe.Sizes is { Length: > 0 } ? shoe.Sizes : [38, 39, 40, 41, 42, 43, 44, 45];
        SizeBox.ItemsSource = sizes;
        SizeBox.SelectedItem = sizes.Contains(42) ? 42 : sizes[0];
        AddToCartBtn.IsEnabled = shoe.Stock > 0;
        AddToCartBtn.Content = shoe.Stock > 0 ? "Kosárba teszem" : "Elfogyott";

        DetailDescription.Text = string.IsNullOrWhiteSpace(shoe.Description) ? "Ehhez a termékhez nincs leírás." : shoe.Description;
        AnimateElement(DetailPanel);
        _ = LoadDetailImageAsync(shoe.Image);
    }

    private async Task LoadDetailImageAsync(string url)
    {
        var req = ++imageRequest;
        DetailImage.Source = null;
        if (string.IsNullOrWhiteSpace(url))
        {
            DetailImageFallback.Text = "Nincs kép";
            DetailImageFallback.Visibility = Visibility.Visible;
            return;
        }

        if (imageCache.TryGetValue(url, out var cachedBytes))
        {
            DetailImage.Source = CreateBitmap(cachedBytes, 700);
            DetailImageFallback.Visibility = Visibility.Collapsed;
            return;
        }

        DetailImageFallback.Text = "Kép betöltése…";
        DetailImageFallback.Visibility = Visibility.Visible;
        try
        {
            var bytes = await ImageClient.GetByteArrayAsync(url);
            imageCache[url] = bytes;
            if (req != imageRequest) return;
            DetailImage.Source = CreateBitmap(bytes, 700);
            DetailImageFallback.Visibility = Visibility.Collapsed;
        }
        catch
        {
            if (req == imageRequest) DetailImageFallback.Text = "A kép nem tölthető be";
        }
    }

    private void UpdateCatalogKpis()
    {
        Kpi1Title.Text = "Elérhető modellek";
        Kpi1Value.Text = $"{allShoes.Count} db";
        Kpi2Title.Text = "Teljes raktárkészlet";
        Kpi2Value.Text = $"{allShoes.Sum(s => s.Stock)} pár";
        Kpi3Title.Text = "Akciós termékek";
        Kpi3Value.Text = $"{allShoes.Count(s => s.OldPrice.HasValue && s.OldPrice > s.Price)} db";
        Kpi4Title.Text = "Katalógus átlagár";
        Kpi4Value.Text = allShoes.Count > 0 ? $"{allShoes.Average(s => s.Price):N0} Ft" : "0 Ft";
    }

    private async Task LoadAdminBackofficeAsync()
    {
        try
        {
            var statsTask = apiClient.GetAdminStatsAsync();
            var ordersTask = apiClient.GetOrdersAsync();
            var inquiriesTask = apiClient.GetInquiriesAsync();
            await Task.WhenAll(statsTask, ordersTask, inquiriesTask);

            var stats = statsTask.Result;
            Kpi1Title.Text = "Összes árbevétel";
            Kpi1Value.Text = $"{stats.TotalRevenue:N0} Ft";
            Kpi2Title.Text = "Aktív rendelések";
            Kpi2Value.Text = $"{stats.ActiveOrders} aktív / {stats.OrderCount} összes";
            Kpi3Title.Text = "Alacsony készlet";
            Kpi3Value.Text = $"{stats.LowStockShoes} modell";
            Kpi4Title.Text = "Nyitott ajánlatkérések";
            Kpi4Value.Text = $"{stats.OpenInquiries} nyitott";

            allOrders = ordersTask.Result;
            allInquiries = inquiriesTask.Result;
            OrdersGrid.ItemsSource = allOrders;
            InquiriesGrid.ItemsSource = allInquiries;
        }
        catch (Exception ex)
        {
            SetStatus($"Admin adatok betöltése sikertelen: {GetErrorMessage(ex)}", true);
        }
    }

    private void UpdateAdminState()
    {
        var isAdmin = apiClient.CurrentUser?.Role == "admin";
        var hasSelection = ProductsList.SelectedItem is not null;
        AddButton.Visibility = isAdmin ? Visibility.Visible : Visibility.Collapsed;
        OrdersTabBtn.Visibility = isAdmin ? Visibility.Visible : Visibility.Collapsed;
        InquiriesTabBtn.Visibility = isAdmin ? Visibility.Visible : Visibility.Collapsed;
        AdminLoginButton.Visibility = apiClient.CurrentUser is null ? Visibility.Visible : Visibility.Collapsed;
        LogoutButton.Visibility = apiClient.CurrentUser is not null ? Visibility.Visible : Visibility.Collapsed;
        EditBtn.Visibility = isAdmin ? Visibility.Visible : Visibility.Collapsed;
        DeleteBtn.Visibility = isAdmin ? Visibility.Visible : Visibility.Collapsed;
        EditBtn.IsEnabled = isAdmin && hasSelection;
        DeleteBtn.IsEnabled = isAdmin && hasSelection;
        AdminHint.Visibility = isAdmin ? Visibility.Collapsed : Visibility.Visible;
    }

    // ───────────────────────── Eseménykezelők ─────────────────────────

    private void SwitchTab(int idx)
    {
        activeTabIndex = idx;
        CatalogView.Visibility = idx == 0 ? Visibility.Visible : Visibility.Collapsed;
        FinderView.Visibility = idx == 1 ? Visibility.Visible : Visibility.Collapsed;
        OrdersView.Visibility = idx == 2 ? Visibility.Visible : Visibility.Collapsed;
        InquiriesView.Visibility = idx == 3 ? Visibility.Visible : Visibility.Collapsed;

        CatalogTabBtn.Style = (Style)FindResource(idx == 0 ? "PrimaryButton" : "SecondaryButton");
        FinderTabBtn.Style = (Style)FindResource(idx == 1 ? "PrimaryButton" : "SecondaryButton");
        OrdersTabBtn.Style = (Style)FindResource(idx == 2 ? "PrimaryButton" : "SecondaryButton");
        InquiriesTabBtn.Style = (Style)FindResource(idx == 3 ? "PrimaryButton" : "SecondaryButton");

        FrameworkElement active = idx switch { 1 => FinderView, 2 => OrdersView, 3 => InquiriesView, _ => CatalogView };
        AnimateElement(active);
    }

    private static void AnimateElement(FrameworkElement element)
    {
        element.RenderTransform = new TranslateTransform(0, 10);
        var fade = new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(260)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } };
        var slide = new DoubleAnimation(10, 0, TimeSpan.FromMilliseconds(280)) { EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut } };
        element.BeginAnimation(OpacityProperty, fade);
        element.RenderTransform.BeginAnimation(TranslateTransform.YProperty, slide);
    }

    private void SearchBox_TextChanged(object sender, TextChangedEventArgs e)
    {
        SearchPlaceholder.Visibility = string.IsNullOrEmpty(SearchBox.Text) ? Visibility.Visible : Visibility.Collapsed;
        RenderProducts();
    }

    private void FilterChanged(object sender, RoutedEventArgs e) => RenderProducts();

    private void ProductsList_SelectionChanged(object sender, SelectionChangedEventArgs e)
    {
        ShowSelectedShoe();
        UpdateAdminState();
    }

    private void OrdersGrid_SelectionChanged(object sender, SelectionChangedEventArgs e) =>
        UpdateOrderStatusButton.IsEnabled = apiClient.CurrentUser?.Role == "admin" && OrdersGrid.SelectedItem is OrderRecord;

    private void InquiriesGrid_SelectionChanged(object sender, SelectionChangedEventArgs e) =>
        UpdateInquiryStatusButton.IsEnabled = apiClient.CurrentUser?.Role == "admin" && InquiriesGrid.SelectedItem is InquiryRecord;
    private async void ProductsList_MouseDoubleClick(object sender, MouseButtonEventArgs e)
    {
        if (apiClient.CurrentUser?.Role == "admin") await EditProductAsync();
    }

    private async void RefreshButton_Click(object sender, RoutedEventArgs e) => await LoadAllDataAsync();
    private void CatalogTabBtn_Click(object sender, RoutedEventArgs e) => SwitchTab(0);
    private void FinderTabBtn_Click(object sender, RoutedEventArgs e) { SwitchTab(1); RenderFinderResults(); }
    private void OrdersTabBtn_Click(object sender, RoutedEventArgs e) => SwitchTab(2);
    private void InquiriesTabBtn_Click(object sender, RoutedEventArgs e) => SwitchTab(3);
    private void FinderFilterChanged(object sender, SelectionChangedEventArgs e) { if (activeTabIndex == 1) RenderFinderResults(); }
    private void FinderRunBtn_Click(object sender, RoutedEventArgs e) => RenderFinderResults();

    private void ThemeToggleButton_Click(object sender, RoutedEventArgs e)
    {
        App.ApplyTheme(!App.IsDarkMode);
        ThemeToggleButton.Content = App.IsDarkMode ? "Nappali mód" : "Éjszakai mód";
    }

    private void RenderFinderResults()
    {
        if (!isInitialized) return;
        var goal = FinderGoalBox.SelectedItem as string;
        var feel = FinderFeelBox.SelectedItem as string;
        var budget = FinderBudgetBox.SelectedItem as string;

        var results = allShoes
        .Where(shoe => shoe.Stock > 0)
        .Where(shoe => MatchesFinderGoal(shoe, goal))
        .Where(shoe => MatchesFinderFeel(shoe, feel))
        .Where(shoe => MatchesFinderBudget(shoe, budget))
        .OrderByDescending(shoe => shoe.Rating)
        .ThenBy(shoe => shoe.Price)
        .Take(3)
        .Select(shoe => new ShoeItemView(shoe))
        .ToList();

        FinderResultsList.ItemsSource = results;
        FinderResultsList.Visibility = results.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        FinderEmptyState.Visibility = results.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    private static bool MatchesFinderGoal(Shoe shoe, string? goal) => goal switch
    {
        "Mindennapi 5–10 km" => shoe.WeightG <= 280,
        "Félmaraton / Maraton" => shoe.Cushioning is "Maximális" or "Stabilizált",
        "Gyors tempó / Verseny" => shoe.WeightG <= 270,
        _ => true
    };

    private static bool MatchesFinderFeel(Shoe shoe, string? feel) => feel switch
    {
        "Kiegyensúlyozott" => shoe.Cushioning is "Kiegyensúlyozott" or "Reszponzív",
        "Maximális csillapítás" => shoe.Cushioning == "Maximális",
        "Extra stabilitás" => shoe.Cushioning == "Stabilizált" || shoe.Category.Contains("Stabil", StringComparison.OrdinalIgnoreCase),
        _ => true
    };

    private static bool MatchesFinderBudget(Shoe shoe, string? budget) => budget switch
    {
        "35 000 Ft alatt" => shoe.Price < 35000,
        "35 000 – 45 000 Ft" => shoe.Price is >= 35000 and <= 45000,
        "45 000 Ft felett" => shoe.Price > 45000,
        _ => true
    };

    private void FinderSelectShoe_Click(object sender, RoutedEventArgs e)
    {
        if (sender is not Button { Tag: Shoe shoe }) return;
        SwitchTab(0);
        SearchBox.Clear();
        BrandFilterBox.SelectedIndex = 0;
        SaleOnlyCheck.IsChecked = false;
        RenderProducts();
        if (ProductsList.ItemsSource is IEnumerable<ShoeItemView> items)
        {
            var match = items.FirstOrDefault(x => x.Shoe.Id.ToString() == shoe.Id.ToString());
            if (match is not null)
            {
                ProductsList.SelectedItem = match;
                ProductsList.ScrollIntoView(match);
            }
        }
    }

    private void AddToCartBtn_Click(object sender, RoutedEventArgs e)
    {
        if (ProductsList.SelectedItem is not ShoeItemView view) return;
        var shoe = view.Shoe;
        if (shoe.Stock <= 0)
        {
            SetStatus($"A(z) {shoe.Name} jelenleg elfogyott.", true);
            return;
        }
        var size = SizeBox.SelectedItem is int s ? s : 42;
        var currentQty = cart.Where(c => c.Shoe.Id.ToString() == shoe.Id.ToString()).Sum(c => c.Quantity);
        if (currentQty + 1 > shoe.Stock)
        {
            SetStatus($"Ebből a modellből maximum {shoe.Stock} pár rendelhető.", true);
            return;
        }
        var idx = cart.FindIndex(c => c.Shoe.Id.ToString() == shoe.Id.ToString() && c.Size == size);
        if (idx >= 0) cart[idx] = cart[idx] with { Quantity = cart[idx].Quantity + 1 };
        else cart.Add(new DesktopCartItem(shoe, size, 1));

        UpdateCartCount();
        SetStatus($"{shoe.Name} (EU {size}) hozzáadva a kosárhoz.");
    }

    private void UpdateCartCount() => CartButton.Content = $"Kosár ({cart.Sum(c => c.Quantity)})";

    private async void CartButton_Click(object sender, RoutedEventArgs e)
    {
        var win = new CartWindow(apiClient, cart, UpdateCartCount) { Owner = this };
        if (win.ShowDialog() == true && win.CreatedOrder is not null)
        {
            await LoadAllDataAsync();
            SetStatus($"Sikeres rendelés: {win.CreatedOrder.OrderNumber} ({win.CreatedOrder.Total:N0} Ft)");
            MessageBox.Show(this,
                $"Rendelés sikeresen rögzítve!\n\nRendelésszám: {win.CreatedOrder.OrderNumber}\nVégösszeg: {win.CreatedOrder.Total:N0} Ft\nÁllapot: {win.CreatedOrder.Status}",
                "StrideLab Rendelés Visszaigazolás",
                MessageBoxButton.OK,
                MessageBoxImage.Information);
        }
    }

    private void TrackButton_Click(object sender, RoutedEventArgs e)
    {
        new OrderTrackWindow(apiClient) { Owner = this }.ShowDialog();
    }

    private void ExportCsvButton_Click(object sender, RoutedEventArgs e)
    {
        var dialog = new SaveFileDialog { Filter = "CSV fájl (*.csv)|*.csv", FileName = "stridelab-katalogus.csv" };
        if (dialog.ShowDialog(this) != true) return;
        var sb = new StringBuilder();
        sb.AppendLine("SKU;Modell;Márka;Kategória;Készlet;Súly (g);Drop (mm);Ár (Ft);Eredeti ár;Értékelés");
        foreach (var s in allShoes)
        {
            var fields = new[]
            {
                CsvField(s.Sku), CsvField(s.Name), CsvField(s.Brand), CsvField(s.Category),
                s.Stock.ToString(CultureInfo.InvariantCulture),
                s.WeightG.ToString(CultureInfo.InvariantCulture),
                s.DropMm.ToString(CultureInfo.InvariantCulture),
                s.Price.ToString(CultureInfo.InvariantCulture),
                s.OldPrice?.ToString(CultureInfo.InvariantCulture) ?? "",
                s.Rating.ToString("0.0", CultureInfo.InvariantCulture)
            };
            sb.AppendLine(string.Join(';', fields));
        }

        try
        {
            File.WriteAllText(dialog.FileName, sb.ToString(), new UTF8Encoding(true));
            SetStatus($"CSV exportálva: {Path.GetFileName(dialog.FileName)}");
        }
        catch (IOException ex)
        {
            SetStatus($"Nem sikerült elmenteni a CSV-fájlt: {ex.Message}", true);
        }
        catch (UnauthorizedAccessException ex)
        {
            SetStatus($"Nincs jogosultság a CSV-fájl mentéséhez: {ex.Message}", true);
        }
    }

    private static string CsvField(string value) =>
        $"\"{value.Replace("\"", "\"\"", StringComparison.Ordinal)}\"";

    private async void AddButton_Click(object sender, RoutedEventArgs e) => await AddProductAsync();
    private async void EditBtn_Click(object sender, RoutedEventArgs e) => await EditProductAsync();
    private async void DeleteBtn_Click(object sender, RoutedEventArgs e) => await DeleteProductAsync();

    private async Task AddProductAsync()
    {
        var win = new ProductWindow { Owner = this };
        if (win.ShowDialog() != true || win.Result is null) return;
        try
        {
            await apiClient.CreateShoeAsync(win.Result);
            await LoadAllDataAsync();
            SetStatus("Az új termék elmentve.");
        }
        catch (Exception ex) { SetStatus($"Nem sikerült elmenteni: {GetErrorMessage(ex)}", true); }
    }

    private async Task EditProductAsync()
    {
        if (ProductsList.SelectedItem is not ShoeItemView view) return;
        var win = new ProductWindow(view.Shoe) { Owner = this };
        if (win.ShowDialog() != true || win.Result is null) return;
        try
        {
            await apiClient.UpdateShoeAsync(view.Shoe.Id, win.Result);
            await LoadAllDataAsync();
            SetStatus("A módosítások elmentve.");
        }
        catch (Exception ex) { SetStatus($"Nem sikerült módosítani: {GetErrorMessage(ex)}", true); }
    }

    private async Task DeleteProductAsync()
    {
        if (ProductsList.SelectedItem is not ShoeItemView view) return;
        var confirm = MessageBox.Show(this, $"Biztosan törlöd ezt a terméket?\n\n{view.Shoe.Name}", "Termék törlése", MessageBoxButton.YesNo, MessageBoxImage.Warning);
        if (confirm != MessageBoxResult.Yes) return;
        try
        {
            await apiClient.DeleteShoeAsync(view.Shoe.Id);
            await LoadAllDataAsync();
            SetStatus("A termék törölve.");
        }
        catch (Exception ex) { SetStatus($"Nem sikerült törölni: {GetErrorMessage(ex)}", true); }
    }

    private async void AdminLoginButton_Click(object sender, RoutedEventArgs e)
    {
        var win = new AdminLoginWindow { Owner = this };
        if (win.ShowDialog() != true) return;
        try
        {
            var user = await apiClient.LoginAsync(win.Email, win.Password);
            if (user.Role != "admin")
            {
                await apiClient.LogoutAsync();
                UpdateAdminState();
                SetStatus("Ehhez a fiókhoz nincs adminisztrátori jogosultság.", true);
                return;
            }
            UpdateAdminState();
            await LoadAdminBackofficeAsync();
            SetStatus($"Bejelentkezve adminként: {user.Email}");
        }
        catch (Exception ex) { SetStatus($"Sikertelen belépés: {GetErrorMessage(ex)}", true); }
    }

    private async void LogoutButton_Click(object sender, RoutedEventArgs e)
    {
        try
        {
            await apiClient.LogoutAsync();
            if (activeTabIndex > 1) SwitchTab(0);
            UpdateAdminState();
            UpdateCatalogKpis();
            SetStatus("Kijelentkeztél, a katalógus most csak olvasható.");
        }
        catch (Exception ex) { SetStatus($"Nem sikerült kijelentkezni: {GetErrorMessage(ex)}", true); }
    }

    private async void UpdateOrderStatus_Click(object sender, RoutedEventArgs e)
    {
        if (OrdersGrid.SelectedItem is not OrderRecord order)
        {
            SetStatus("Jelölj ki egy rendelést a státusz módosításához.", true);
            return;
        }
        if (OrderStatusBox.SelectedItem is not string nextStatus) return;
        try
        {
            await apiClient.UpdateOrderStatusAsync(order.Id, nextStatus);
            await LoadAdminBackofficeAsync();
            SetStatus($"A(z) {order.OrderNumber} rendelés állapota frissült: {nextStatus}");
        }
        catch (Exception ex) { SetStatus($"Hiba: {GetErrorMessage(ex)}", true); }
    }

    private async void UpdateInquiryStatus_Click(object sender, RoutedEventArgs e)
    {
        if (InquiriesGrid.SelectedItem is not InquiryRecord inquiry)
        {
            SetStatus("Jelölj ki egy ajánlatkérést a státusz módosításához.", true);
            return;
        }
        if (InquiryStatusBox.SelectedItem is not string nextStatus) return;
        try
        {
            await apiClient.UpdateInquiryStatusAsync(inquiry.Id, nextStatus);
            await LoadAdminBackofficeAsync();
            SetStatus($"A(z) #{inquiry.Id} ajánlatkérés állapota frissült: {nextStatus}");
        }
        catch (Exception ex) { SetStatus($"Hiba: {GetErrorMessage(ex)}", true); }
    }

    private void SetStatus(string text, bool isError = false)
    {
        StatusText.Text = text;
        StatusText.SetResourceReference(TextBlock.ForegroundProperty, isError ? "SaleRed" : "TextMuted");
    }

    private static string GetErrorMessage(Exception error)
    {
        if (error is HttpRequestException) return "a backend nem érhető el (npm start).";
        if (error is not InvalidOperationException) return error.Message;
        try
        {
            using var response = JsonDocument.Parse(error.Message);
            if (response.RootElement.TryGetProperty("error", out var message)) return message.GetString() ?? error.Message;
        }
        catch (JsonException) { }
        return error.Message;
    }
}
