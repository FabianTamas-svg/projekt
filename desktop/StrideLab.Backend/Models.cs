using System.Text.Json;
using System.Text.Json.Serialization;

namespace StrideLab.Backend;

public sealed record Shoe(
    object Id,
    string Sku,
    string Name,
    string Brand,
    string Category,
    string Gender,
    string Description,
    decimal Price,
    decimal? OldPrice,
    int Stock,
    int[] Sizes,
    string Surface,
    int WeightG,
    int DropMm,
    string Cushioning,
    string Badge,
    double Rating,
    int ReviewCount,
    bool Featured,
    string Image);

public sealed class ShoeInput
{
    public JsonElement Id { get; set; }
    public string? Name { get; set; }
    public string? Brand { get; set; }
    public string? Category { get; set; }
    public string? Gender { get; set; }
    public string? Description { get; set; }
    public decimal? Price { get; set; }
    public JsonElement OldPrice { get; set; }
    public int? Stock { get; set; }
    public int[]? Sizes { get; set; }
    public string? Surface { get; set; }
    public int? WeightG { get; set; }
    public int? DropMm { get; set; }
    public string? Cushioning { get; set; }
    public string? Badge { get; set; }
    public double? Rating { get; set; }
    public int? ReviewCount { get; set; }
    public bool? Featured { get; set; }
    public string? Image { get; set; }
    public string? Sku { get; set; }
}

public sealed record PublicUser(int Id, string Email, string DisplayName, string Role);
public sealed record AuthResponse(PublicUser? User);
public sealed record LoginInput(string? Email, string? Password);
public sealed record RegisterInput(string? Email, string? DisplayName, string? Password);
public sealed record ProfileInput(string? DisplayName);
public sealed record StatusInput(string? Status);
public sealed record PromoInput(string? Code, decimal? Subtotal);
public sealed record PromoResult(bool Valid, string Code, decimal DiscountAmount, string Label);
public sealed record PromoError(string Error);
public sealed record OrderItemInput(string? ShoeId, int? Size, int? Quantity);
public sealed record OrderCreateInput(
    string? CustomerName,
    string? CustomerEmail,
    string? CustomerPhone,
    string? ShippingPostal,
    string? ShippingCity,
    string? ShippingAddress,
    string? ShippingMethod,
    string? PaymentMethod,
    string? PromoCode,
    List<OrderItemInput>? Items,
    string? Note = null);
public sealed record InquiryInput(string? Name, string? Email, string? Company, string? Topic, string? Message);
public sealed record ReviewInput(string? AuthorName, int? Rating, string? Comment);

public sealed record AdminStats(
    decimal TotalRevenue,
    int OrderCount,
    int ActiveOrders,
    int LowStockShoes,
    int TotalShoes,
    int OpenInquiries,
    int SubscriberCount);

public sealed record OrderItem(
    int Id,
    string ShoeId,
    string ShoeName,
    string ShoeBrand,
    string ShoeImage,
    int Size,
    int Quantity,
    decimal UnitPrice);

public sealed record Order(
    int Id,
    string OrderNumber,
    int? UserId,
    string CustomerName,
    string CustomerEmail,
    string CustomerPhone,
    string ShippingAddress,
    string ShippingCity,
    string ShippingPostal,
    string ShippingMethod,
    string PaymentMethod,
    string PromoCode,
    decimal Subtotal,
    decimal DiscountAmount,
    decimal ShippingFee,
    decimal Total,
    string Status,
    string Note,
    string CreatedAt,
    List<OrderItem> Items);

public sealed record Inquiry(
    int Id,
    string Name,
    string Email,
    string Company,
    string Topic,
    string Message,
    string Status,
    [property: JsonPropertyName("created_at")] string CreatedAt);

public sealed record Review(
    int Id,
    string ShoeId,
    string AuthorName,
    int Rating,
    string Comment,
    int Verified,
    string CreatedAt);

public sealed record ReviewList(double Rating, int ReviewCount, List<Review> Reviews);
public sealed record NewsletterSubscriber(int Id, string Email, string CreatedAt, bool AlreadySubscribed);
