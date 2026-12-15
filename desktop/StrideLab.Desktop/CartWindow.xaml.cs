using System.Windows;
using System.Windows.Controls;

namespace StrideLab.Desktop;

public partial class CartWindow : Window
{
    private readonly ShoeApiClient apiClient;
    private readonly List<DesktopCartItem> cart;
    private readonly Action onCartChanged;
    private PromoResult? appliedPromo;

    public OrderRecord? CreatedOrder { get; private set; }

    public CartWindow(ShoeApiClient apiClient, List<DesktopCartItem> cart, Action onCartChanged)
    {
        InitializeComponent();
        this.apiClient = apiClient;
        this.cart = cart;
        this.onCartChanged = onCartChanged;

        ShippingBox.ItemsSource = new[] { "Házhozszállítás", "Csomagautomata", "Személyes átvétel" };
        ShippingBox.SelectedIndex = 0;
        PaymentBox.ItemsSource = new[] { "Online bankkártya", "Utánvét", "Céges átutalás" };
        PaymentBox.SelectedIndex = 0;

        if (apiClient.CurrentUser is not null)
        {
            NameBox.Text = apiClient.CurrentUser.DisplayName;
            EmailBox.Text = apiClient.CurrentUser.Email;
        }

        RefreshItems();
    }

    private void RefreshItems()
    {
        ItemsList.ItemsSource = null;
        ItemsList.ItemsSource = cart;
        SubmitBtn.IsEnabled = cart.Count > 0;
        ApplyPromoButton.IsEnabled = cart.Count > 0;
        RemoveBtn.IsEnabled = ItemsList.SelectedItem is DesktopCartItem;
        RefreshSummary();
    }

    private void ItemsList_SelectionChanged(object sender, SelectionChangedEventArgs e) =>
        RemoveBtn.IsEnabled = ItemsList.SelectedItem is DesktopCartItem;

    private void RefreshSummary()
    {
        var subtotal = cart.Sum(i => i.LineTotal);
        var discount = appliedPromo is not null ? Math.Min(appliedPromo.DiscountAmount, subtotal) : 0;
        var afterDiscount = Math.Max(0, subtotal - discount);
        var isPickup = ShippingBox.SelectedItem?.ToString() == "Személyes átvétel";
        var shipping = subtotal == 0 || isPickup || afterDiscount >= 35000 ? 0 : 1990;
        var total = afterDiscount + shipping;
        SummaryText.Text = $"Végösszeg: {total:N0} Ft" + (shipping == 0 && subtotal > 0 ? " (Ingyenes szállítás)" : subtotal > 0 ? $" (+{shipping:N0} Ft szállítás)" : "");
    }

    private void ShippingBox_Changed(object sender, SelectionChangedEventArgs e) => RefreshSummary();

    private void RemoveBtn_Click(object sender, RoutedEventArgs e)
    {
        if (ItemsList.SelectedItem is not DesktopCartItem selected)
        {
            ErrorText.Text = "Előbb jelölj ki egy kosártételt.";
            return;
        }

        var promoWasApplied = appliedPromo is not null;
        cart.Remove(selected);
        appliedPromo = null;
        if (promoWasApplied)
        {
            PromoBox.Clear();
            PromoStatusText.Text = "A kosár változott; alkalmazd újra a kupont.";
            PromoStatusText.SetResourceReference(TextBlock.ForegroundProperty, "SaleRed");
            PromoStatusText.Visibility = Visibility.Visible;
        }

        onCartChanged();
        RefreshItems();
    }

    private async void ApplyPromo_Click(object sender, RoutedEventArgs e)
    {
        if (cart.Count == 0)
        {
            PromoStatusText.Text = "A kupon alkalmazásához tegyél terméket a kosárba.";
            PromoStatusText.SetResourceReference(TextBlock.ForegroundProperty, "SaleRed");
            PromoStatusText.Visibility = Visibility.Visible;
            return;
        }

        var code = PromoBox.Text.Trim();
        if (string.IsNullOrEmpty(code))
        {
            appliedPromo = null;
            PromoStatusText.Visibility = Visibility.Collapsed;
            RefreshSummary();
            return;
        }

        ApplyPromoButton.IsEnabled = false;
        try
        {
            var subtotal = cart.Sum(i => i.LineTotal);
            appliedPromo = await apiClient.ValidatePromoAsync(code, subtotal);
            PromoStatusText.Text = $"✓ {appliedPromo.Label} (-{appliedPromo.DiscountAmount:N0} Ft)";
            PromoStatusText.SetResourceReference(TextBlock.ForegroundProperty, "BrandAccent");
            PromoStatusText.Visibility = Visibility.Visible;
            RefreshSummary();
        }
        catch (Exception ex)
        {
            appliedPromo = null;
            PromoStatusText.Text = ex.Message;
            PromoStatusText.SetResourceReference(TextBlock.ForegroundProperty, "SaleRed");
            PromoStatusText.Visibility = Visibility.Visible;
            RefreshSummary();
        }
        finally
        {
            ApplyPromoButton.IsEnabled = cart.Count > 0;
        }
    }

    private async void SubmitBtn_Click(object sender, RoutedEventArgs e)
    {
        if (cart.Count == 0) return;
        if (string.IsNullOrWhiteSpace(NameBox.Text) ||
            string.IsNullOrWhiteSpace(EmailBox.Text) ||
            string.IsNullOrWhiteSpace(PhoneBox.Text) ||
            string.IsNullOrWhiteSpace(PostalBox.Text) ||
            string.IsNullOrWhiteSpace(CityBox.Text) ||
            string.IsNullOrWhiteSpace(AddressBox.Text))
        {
            ErrorText.Text = "Minden csillaggal jelölt mező kitöltése kötelező.";
            return;
        }

        SubmitBtn.IsEnabled = false;
        try
        {
            var input = new OrderCreateInput(
                NameBox.Text.Trim(),
                EmailBox.Text.Trim(),
                PhoneBox.Text.Trim(),
                PostalBox.Text.Trim(),
                CityBox.Text.Trim(),
                AddressBox.Text.Trim(),
                ShippingBox.SelectedItem?.ToString() ?? "Házhozszállítás",
                PaymentBox.SelectedItem?.ToString() ?? "Online bankkártya",
                appliedPromo?.Code ?? "",
                cart.Select(c => new OrderCreateItem(c.Shoe.Id.ToString(), c.Size, c.Quantity)).ToList());

            CreatedOrder = await apiClient.CreateOrderAsync(input);
            cart.Clear();
            onCartChanged();
            DialogResult = true;
        }
        catch (Exception ex)
        {
            ErrorText.Text = ex.Message;
            SubmitBtn.IsEnabled = true;
        }
    }
}
