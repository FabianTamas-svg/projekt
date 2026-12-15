using System.Text.Json;
using System.Windows.Media;

namespace StrideLab.Desktop;

public sealed record Shoe(
    JsonElement Id,
    string Name,
    string Brand,
    string Category,
    string Gender,
    string Description,
    decimal Price,
    decimal? OldPrice,
    string Image,
    string Sku = "",
    int Stock = 15,
    string Surface = "Aszfalt",
    int WeightG = 270,
    int DropMm = 8,
    string Cushioning = "Kiegyensúlyozott",
    string Badge = "",
    double Rating = 4.8,
    int ReviewCount = 12,
    int[]? Sizes = null);

public sealed class ShoeItemView
{
    public Shoe Shoe { get; }
    public ImageSource? Thumbnail { get; set; }

    public ShoeItemView(Shoe shoe, ImageSource? thumbnail = null)
    {
        Shoe = shoe;
        Thumbnail = thumbnail;
    }

    public string TitleDisplay => string.IsNullOrWhiteSpace(Shoe.Badge) ? Shoe.Name : $"{Shoe.Name}  •  {Shoe.Badge}";
    public bool IsOnSale => Shoe.OldPrice.HasValue && Shoe.OldPrice.Value > Shoe.Price;
    public string PriceText => $"{Shoe.Price:N0} Ft";
    public string OldPriceText => IsOnSale ? $"{Shoe.OldPrice!.Value:N0} Ft" : string.Empty;
    public string StockText => Shoe.Stock <= 0 ? "Elfogyott" : Shoe.Stock <= 5 ? $"Utolsó {Shoe.Stock} db" : $"Raktáron: {Shoe.Stock} db";
    public string MetaText => $"{Shoe.Brand} • {Shoe.Category} • {Shoe.WeightG}g • ★ {Shoe.Rating:0.0} • {StockText}";
    public string DiscountBadge => IsOnSale
        ? $"-{decimal.Round((Shoe.OldPrice!.Value - Shoe.Price) / Shoe.OldPrice.Value * 100, 0, MidpointRounding.AwayFromZero):0}%"
        : string.Empty;
}

public sealed record DesktopCartItem(Shoe Shoe, int Size, int Quantity)
{
    public string DisplayLine => $"{Shoe.Name} (EU {Size}) × {Quantity} — {Shoe.Price * Quantity:N0} Ft";
    public decimal LineTotal => Shoe.Price * Quantity;
}
