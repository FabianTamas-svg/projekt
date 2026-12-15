using System.Windows;

namespace StrideLab.Desktop;

public partial class OrderTrackWindow : Window
{
    private readonly ShoeApiClient apiClient;

    public OrderTrackWindow(ShoeApiClient apiClient)
    {
        InitializeComponent();
        this.apiClient = apiClient;
        Loaded += (_, _) => OrderNumberBox.Focus();
    }

    private async void SearchBtn_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(OrderNumberBox.Text) || string.IsNullOrWhiteSpace(EmailBox.Text))
        {
            ResultCard.Visibility = Visibility.Visible;
            ResultText.SetResourceReference(System.Windows.Controls.TextBlock.ForegroundProperty, "SaleRed");
            ResultText.Text = "Add meg a rendelésszámot és az e-mail-címet.";
            return;
        }
        try
        {
            var order = await apiClient.TrackOrderAsync(OrderNumberBox.Text.Trim(), EmailBox.Text.Trim());
            ResultCard.Visibility = Visibility.Visible;
            ResultText.SetResourceReference(System.Windows.Controls.TextBlock.ForegroundProperty, "TextPrimary");
            var items = string.Join("\n", order.Items.Select(i => $"• {i.ShoeName} (EU {i.Size}) × {i.Quantity}"));
            ResultText.Text = $"Állapot: {order.Status}\nMegrendelő: {order.CustomerName}\nSzállítás: {order.ShippingMethod}\nVégösszeg: {order.Total:N0} Ft\n{items}";
        }
        catch (Exception ex)
        {
            ResultCard.Visibility = Visibility.Visible;
            ResultText.SetResourceReference(System.Windows.Controls.TextBlock.ForegroundProperty, "SaleRed");
            ResultText.Text = ex.Message;
        }
    }
}
