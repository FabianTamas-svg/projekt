using System.Net;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;

namespace StrideLab.Desktop;

public sealed class ShoeApiClient
{
    private readonly HttpClient client = new(new HttpClientHandler
    {
        CookieContainer = new CookieContainer(),
        UseCookies = true
    }) { BaseAddress = new Uri("http://localhost:3000/api/") };

    public AuthUser? CurrentUser { get; private set; }

    public async Task<AuthUser?> GetCurrentUserAsync(CancellationToken cancellationToken = default)
    {
        using var response = await client.GetAsync("auth/me", cancellationToken);
        var result = await ReadResponseAsync<AuthResponse>(response, cancellationToken);
        CurrentUser = result.User;
        return CurrentUser;
    }

    public async Task<AuthUser> LoginAsync(string email, string password, CancellationToken cancellationToken = default)
    {
        using var response = await client.PostAsJsonAsync("auth/login", new LoginInput(email, password), cancellationToken);
        var result = await ReadResponseAsync<AuthResponse>(response, cancellationToken);
        CurrentUser = result.User ?? throw new InvalidOperationException("A szerver nem adott vissza felhasználói fiókot.");
        return CurrentUser;
    }

    public async Task LogoutAsync(CancellationToken cancellationToken = default)
    {
        using var response = await client.PostAsync("auth/logout", null, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(await ReadErrorMessageAsync(response, cancellationToken));
        }
        CurrentUser = null;
    }

    public async Task<List<Shoe>> GetShoesAsync(CancellationToken cancellationToken = default)
    {
        return await client.GetFromJsonAsync<List<Shoe>>("shoes", cancellationToken) ?? [];
    }

    public async Task<Shoe> CreateShoeAsync(ShoeInput input, CancellationToken cancellationToken = default)
    {
        using var response = await client.PostAsJsonAsync("shoes", input, cancellationToken);
        return await ReadResponseAsync<Shoe>(response, cancellationToken);
    }

    public async Task<Shoe> UpdateShoeAsync(JsonElement id, ShoeInput input, CancellationToken cancellationToken = default)
    {
        using var response = await client.PutAsJsonAsync($"shoes/{GetIdValue(id)}", input, cancellationToken);
        return await ReadResponseAsync<Shoe>(response, cancellationToken);
    }

    public async Task DeleteShoeAsync(JsonElement id, CancellationToken cancellationToken = default)
    {
        using var response = await client.DeleteAsync($"shoes/{GetIdValue(id)}", cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(await ReadErrorMessageAsync(response, cancellationToken));
        }
    }

    public async Task<AdminStats> GetAdminStatsAsync(CancellationToken cancellationToken = default)
    {
        using var response = await client.GetAsync("admin/stats", cancellationToken);
        return await ReadResponseAsync<AdminStats>(response, cancellationToken);
    }

    public async Task<List<OrderRecord>> GetOrdersAsync(CancellationToken cancellationToken = default)
    {
        using var response = await client.GetAsync("orders", cancellationToken);
        var result = await ReadResponseAsync<OrdersResponse>(response, cancellationToken);
        return result.Orders;
    }

    public async Task<OrderRecord> UpdateOrderStatusAsync(int orderId, string status, CancellationToken cancellationToken = default)
    {
        using var response = await client.PatchAsJsonAsync($"orders/{orderId}/status", new StatusUpdateInput(status), cancellationToken);
        var result = await ReadResponseAsync<SingleOrderResponse>(response, cancellationToken);
        return result.Order;
    }

    public async Task<List<InquiryRecord>> GetInquiriesAsync(CancellationToken cancellationToken = default)
    {
        using var response = await client.GetAsync("inquiries", cancellationToken);
        var result = await ReadResponseAsync<InquiriesResponse>(response, cancellationToken);
        return result.Inquiries;
    }

    public async Task<InquiryRecord> UpdateInquiryStatusAsync(int inquiryId, string status, CancellationToken cancellationToken = default)
    {
        using var response = await client.PatchAsJsonAsync($"inquiries/{inquiryId}", new StatusUpdateInput(status), cancellationToken);
        var result = await ReadResponseAsync<SingleInquiryResponse>(response, cancellationToken);
        return result.Inquiry;
    }

    public async Task<PromoResult> ValidatePromoAsync(string code, decimal subtotal, CancellationToken cancellationToken = default)
    {
        using var response = await client.PostAsJsonAsync("promo/validate", new PromoValidateInput(code, subtotal), cancellationToken);
        return await ReadResponseAsync<PromoResult>(response, cancellationToken);
    }

    public async Task<OrderRecord> CreateOrderAsync(OrderCreateInput input, CancellationToken cancellationToken = default)
    {
        using var response = await client.PostAsJsonAsync("orders", input, cancellationToken);
        var result = await ReadResponseAsync<SingleOrderResponse>(response, cancellationToken);
        return result.Order;
    }

    public async Task<OrderRecord> TrackOrderAsync(string orderNumber, string email, CancellationToken cancellationToken = default)
    {
        var url = $"orders/track?orderNumber={Uri.EscapeDataString(orderNumber)}&email={Uri.EscapeDataString(email)}";
        using var response = await client.GetAsync(url, cancellationToken);
        var result = await ReadResponseAsync<SingleOrderResponse>(response, cancellationToken);
        return result.Order;
    }

    public async Task<ReviewsResponse> GetReviewsAsync(JsonElement shoeId, CancellationToken cancellationToken = default)
    {
        using var response = await client.GetAsync($"shoes/{GetIdValue(shoeId)}/reviews", cancellationToken);
        return await ReadResponseAsync<ReviewsResponse>(response, cancellationToken);
    }

    private static async Task<T> ReadResponseAsync<T>(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException(await ReadErrorMessageAsync(response, cancellationToken));
        }

        return (await response.Content.ReadFromJsonAsync<T>(cancellationToken: cancellationToken))
            ?? throw new InvalidOperationException("A szerver üres választ adott.");
    }

    private static async Task<string> ReadErrorMessageAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        try
        {
            using var document = JsonDocument.Parse(body);
            if (document.RootElement.TryGetProperty("error", out var error) &&
                error.ValueKind == JsonValueKind.String)
            {
                var errorMessage = error.GetString();
                if (!string.IsNullOrWhiteSpace(errorMessage))
                    return errorMessage;
            }
        }
        catch (JsonException)
        {
        }

        return string.IsNullOrWhiteSpace(body)
            ? $"A szerver hibát adott: HTTP {(int)response.StatusCode}."
            : body;
    }

    private static string GetIdValue(JsonElement id) => id.ValueKind switch
    {
        JsonValueKind.String => Uri.EscapeDataString(id.GetString() ?? string.Empty),
        JsonValueKind.Number => id.ToString(),
        _ => throw new InvalidOperationException("Érvénytelen termékazonosító.")
    };
}

public sealed record ShoeInput(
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
    string Badge = "");

public sealed record AuthUser(int Id, string Email, string DisplayName, string Role);

public sealed record AuthResponse(AuthUser? User);

public sealed record LoginInput(string Email, string Password);

public sealed record StatusUpdateInput(string Status);

public sealed record AdminStats(
    decimal TotalRevenue,
    int OrderCount,
    int ActiveOrders,
    int LowStockShoes,
    int TotalShoes,
    int OpenInquiries,
    int SubscriberCount);

public sealed record OrderItemRecord(
    int Id,
    string ShoeId,
    string ShoeName,
    string ShoeBrand,
    int Size,
    int Quantity,
    decimal UnitPrice);

public sealed record OrderRecord(
    int Id,
    string OrderNumber,
    string CustomerName,
    string CustomerEmail,
    string ShippingAddress,
    string ShippingCity,
    string ShippingPostal,
    string ShippingMethod,
    string PaymentMethod,
    decimal Total,
    string Status,
    string CreatedAt,
    List<OrderItemRecord> Items);

public sealed record OrdersResponse(List<OrderRecord> Orders);
public sealed record SingleOrderResponse(OrderRecord Order);

public sealed record InquiryRecord(
    int Id,
    string Name,
    string Email,
    string Company,
    string Topic,
    string Message,
    string Status,
    string Created_At);

public sealed record InquiriesResponse(List<InquiryRecord> Inquiries);
public sealed record SingleInquiryResponse(InquiryRecord Inquiry);

public sealed record PromoValidateInput(string Code, decimal Subtotal);
public sealed record PromoResult(bool Valid, string Code, decimal DiscountAmount, string Label);

public sealed record OrderCreateItem(string ShoeId, int Size, int Quantity);
public sealed record OrderCreateInput(
    string CustomerName,
    string CustomerEmail,
    string CustomerPhone,
    string ShippingPostal,
    string ShippingCity,
    string ShippingAddress,
    string ShippingMethod,
    string PaymentMethod,
    string PromoCode,
    List<OrderCreateItem> Items);

public sealed record ReviewRecord(int Id, string AuthorName, int Rating, string Comment, int Verified, string CreatedAt);
public sealed record ReviewsResponse(double Rating, int ReviewCount, List<ReviewRecord> Reviews);
