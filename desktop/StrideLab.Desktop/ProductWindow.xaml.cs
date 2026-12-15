using System.Windows;

namespace StrideLab.Desktop;

public partial class ProductWindow : Window
{
    public ShoeInput? Result { get; private set; }

    public ProductWindow(Shoe? shoe = null)
    {
        InitializeComponent();
        if (shoe is not null)
        {
            Title = "Termék szerkesztése";
            HeadingText.Text = "Termék szerkesztése";
            NameBox.Text = shoe.Name;
            BrandBox.Text = shoe.Brand;
            CategoryBox.Text = shoe.Category;
            GenderBox.Text = shoe.Gender;
            SkuBox.Text = shoe.Sku;
            BadgeBox.Text = shoe.Badge;
            StockBox.Text = shoe.Stock.ToString();
            WeightBox.Text = shoe.WeightG.ToString();
            DropBox.Text = shoe.DropMm.ToString();
            SurfaceBox.Text = shoe.Surface;
            CushioningBox.Text = shoe.Cushioning;
            PriceBox.Text = shoe.Price.ToString("0");
            ImageBox.Text = shoe.Image;
            DescriptionBox.Text = shoe.Description;
            if (shoe.OldPrice.HasValue)
            {
                SaleCheck.IsChecked = true;
                OldPriceBox.IsEnabled = true;
                OldPriceBox.Text = shoe.OldPrice.Value.ToString("0");
            }
        }
    }

    private void SaleCheck_Changed(object sender, RoutedEventArgs e)
    {
        OldPriceBox.IsEnabled = SaleCheck.IsChecked == true;
    }

    private void SaveBtn_Click(object sender, RoutedEventArgs e)
    {
        if (string.IsNullOrWhiteSpace(NameBox.Text) || string.IsNullOrWhiteSpace(BrandBox.Text) || string.IsNullOrWhiteSpace(CategoryBox.Text))
        {
            ErrorText.Text = "A név, a márka és a kategória megadása kötelező.";
            return;
        }
        if (!int.TryParse(PriceBox.Text.Trim(), out var price) || price <= 0)
        {
            ErrorText.Text = "Az ár pozitív egész szám legyen forintban.";
            return;
        }
        int? oldPrice = null;
        if (SaleCheck.IsChecked == true)
        {
            if (!int.TryParse(OldPriceBox.Text.Trim(), out var parsedOld) || parsedOld <= price)
            {
                ErrorText.Text = "Az eredeti árnak magasabbnak kell lennie a jelenlegi árnál.";
                return;
            }
            oldPrice = parsedOld;
        }
        var image = ImageBox.Text.Trim();
        if (image.Length > 0 && (!Uri.TryCreate(image, UriKind.Absolute, out var uri) || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)))
        {
            ErrorText.Text = "A kép címe érvényes HTTP vagy HTTPS URL legyen.";
            return;
        }

        int.TryParse(StockBox.Text.Trim(), out var stock);
        int.TryParse(WeightBox.Text.Trim(), out var weight);
        int.TryParse(DropBox.Text.Trim(), out var drop);

        Result = new ShoeInput(
            NameBox.Text.Trim(),
            BrandBox.Text.Trim(),
            CategoryBox.Text.Trim(),
            GenderBox.Text.Trim(),
            DescriptionBox.Text.Trim(),
            price,
            oldPrice,
            image,
            SkuBox.Text.Trim(),
            Math.Max(0, stock),
            string.IsNullOrWhiteSpace(SurfaceBox.Text) ? "Aszfalt" : SurfaceBox.Text.Trim(),
            weight > 0 ? weight : 270,
            Math.Clamp(drop, 0, 30),
            string.IsNullOrWhiteSpace(CushioningBox.Text) ? "Kiegyensúlyozott" : CushioningBox.Text.Trim(),
            BadgeBox.Text.Trim());
        DialogResult = true;
    }
}
