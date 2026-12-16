using System.Diagnostics;
using System.Net.Mail;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.Data.Sqlite;
using Scrypt;
using StrideLab.Backend;

var builder = WebApplication.CreateBuilder(args);
var port = int.TryParse(Environment.GetEnvironmentVariable("PORT"), out var configuredPort) ? configuredPort : 3000;
builder.WebHost.UseUrls($"http://localhost:{port}");
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 1024 * 1024);
builder.Services.Configure<JsonOptions>(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.PropertyNameCaseInsensitive = true;
});

var contentRoot = Environment.GetEnvironmentVariable("STRIDELAB_CONTENT_ROOT") ?? Directory.GetCurrentDirectory();
var vueBuildRoot = Path.Combine(contentRoot, "frontend", "dist");
var publishedVueRoot = Path.Combine(contentRoot, "wwwroot");
var staticRoot = Directory.Exists(vueBuildRoot)
    ? vueBuildRoot
    : File.Exists(Path.Combine(publishedVueRoot, "index.html"))
        ? publishedVueRoot
        : contentRoot;
var isSourceCheckout = File.Exists(Path.Combine(contentRoot, "desktop", "StrideLab.Backend", "StrideLab.Backend.csproj"));
var defaultDataRoot = isSourceCheckout
    ? contentRoot
    : Path.Combine(contentRoot, "App_Data");
var databasePath = Environment.GetEnvironmentVariable("STRIDELAB_DB_PATH") ?? Path.Combine(defaultDataRoot, "data", "stridelab.sqlite");
var store = new Store(databasePath, Path.Combine(contentRoot, "db.json"));
var startedAt = Stopwatch.StartNew();

var app = builder.Build();
app.Use(async (context, next) =>
{
    context.Response.Headers.XContentTypeOptions = "nosniff";
    context.Response.Headers.XFrameOptions = "SAMEORIGIN";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers.AccessControlAllowOrigin = "*";
    context.Response.Headers.AccessControlAllowMethods = "GET, POST, PUT, PATCH, DELETE, OPTIONS";
    context.Response.Headers.AccessControlAllowHeaders = "Content-Type, Authorization";

    if (HttpMethods.IsOptions(context.Request.Method))
    {
        context.Response.StatusCode = StatusCodes.Status204NoContent;
        return;
    }

    try
    {
        await next();
    }
    catch (ApiException exception)
    {
        if (!context.Response.HasStarted)
        {
            context.Response.Clear();
            await WriteError(context, exception.StatusCode, exception.Message);
        }
    }
    catch (JsonException)
    {
        if (!context.Response.HasStarted)
        {
            context.Response.Clear();
            await WriteError(context, StatusCodes.Status400BadRequest, "Érvénytelen JSON kérés.");
        }
    }
    catch (SqliteException exception) when (exception.SqliteErrorCode == 19)
    {
        if (!context.Response.HasStarted)
        {
            context.Response.Clear();
            await WriteError(context, StatusCodes.Status409Conflict, "Az adat ütközik egy már létező rekorddal.");
        }
    }
    catch (Exception exception)
    {
        app.Logger.LogError(exception, "Nem kezelt hiba a kérés feldolgozása közben.");
        if (!context.Response.HasStarted)
        {
            context.Response.Clear();
            await WriteError(context, StatusCodes.Status500InternalServerError, "Belső szerverhiba.");
        }
    }
});

app.MapGet("/api/health", () => Results.Json(new { status = "ok", service = "stridelab-webshop", uptimeSeconds = (int)Math.Round(startedAt.Elapsed.TotalSeconds) }));

app.MapGet("/api/shoes", () => Results.Json(store.GetShoes()));
app.MapGet("/api/shoes/{id}", (string id) =>
{
    var shoe = store.GetShoe(Uri.UnescapeDataString(id));
    return shoe is null ? Error(404, "A termék nem található.") : Results.Json(shoe);
});
app.MapPost("/api/shoes", (HttpContext context, ShoeInput input) =>
{
    if (!RequireAdmin(context, store)) return Error(GetSessionUser(context, store) is null ? 401 : 403,
        GetSessionUser(context, store) is null ? "A művelethez bejelentkezés szükséges." : "A termékkatalógust csak adminisztrátor módosíthatja.");
    var error = ValidateShoe(input, null);
    if (error is not null) return Error(400, error);
    return Results.Json(store.CreateShoe(input), statusCode: 201);
});
app.MapPut("/api/shoes/{id}", (HttpContext context, string id, ShoeInput input) =>
{
    if (!RequireAdmin(context, store)) return Error(GetSessionUser(context, store) is null ? 401 : 403,
        GetSessionUser(context, store) is null ? "A művelethez bejelentkezés szükséges." : "A termékkatalógust csak adminisztrátor módosíthatja.");
    id = Uri.UnescapeDataString(id);
    var existing = store.GetShoe(id);
    if (existing is null) return Error(404, "A termék nem található.");
    var error = ValidateShoe(input, existing);
    if (error is not null) return Error(400, error);
    return Results.Json(store.UpdateShoe(id, input));
});
app.MapDelete("/api/shoes/{id}", (HttpContext context, string id) =>
{
    if (!RequireAdmin(context, store)) return Error(GetSessionUser(context, store) is null ? 401 : 403,
        GetSessionUser(context, store) is null ? "A művelethez bejelentkezés szükséges." : "A termékkatalógust csak adminisztrátor módosíthatja.");
    var shoe = store.DeleteShoe(Uri.UnescapeDataString(id));
    return shoe is null ? Error(404, "A termék nem található.") : Results.Json(shoe);
});

app.MapGet("/api/shoes/{id}/reviews", (string id) => Results.Json(store.GetReviews(Uri.UnescapeDataString(id))));
app.MapPost("/api/shoes/{id}/reviews", (HttpContext context, string id, ReviewInput input) =>
{
    id = Uri.UnescapeDataString(id);
    if (store.GetShoe(id) is null) return Error(404, "A termék nem található.");
    var user = GetSessionUser(context, store);
    var author = string.IsNullOrWhiteSpace(input.AuthorName) ? user?.DisplayName ?? "" : input.AuthorName.Trim();
    var comment = input.Comment?.Trim() ?? "";
    if (author.Length is 0 or > 60) return Error(400, "A véleményhez add meg a neved (max. 60 karakter).");
    if (input.Rating is < 1 or > 5 or null) return Error(400, "Az értékelés 1 és 5 csillag között lehet.");
    if (comment.Length is < 5 or > 600) return Error(400, "A vélemény szövege 5 és 600 karakter között legyen.");
    var (review, shoe) = store.CreateReview(id, author, input.Rating.Value, comment, user is not null);
    return Results.Json(new { review, rating = shoe.Rating, reviewCount = shoe.ReviewCount }, statusCode: 201);
});

app.MapGet("/api/auth/me", (HttpContext context) => Results.Json(new AuthResponse(GetSessionUser(context, store))));
app.MapPatch("/api/auth/me", (HttpContext context, ProfileInput input) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A művelethez bejelentkezés szükséges.");
    var name = input.DisplayName?.Trim() ?? "";
    if (name.Length is < 1 or > 80) return Error(400, "A megjelenített név 1 és 80 karakter között legyen.");
    return Results.Json(new AuthResponse(store.UpdateUserProfile(user.Id, name)));
});
app.MapPost("/api/auth/register", (HttpContext context, RegisterInput input) =>
{
    var email = input.Email?.Trim().ToLowerInvariant() ?? "";
    var displayName = input.DisplayName?.Trim() ?? "";
    if (!IsValidEmail(email)) return Error(400, "Adj meg érvényes e-mail-címet.");
    if (displayName.Length == 0) return Error(400, "A név megadása kötelező.");
    if (input.Password is null || input.Password.Length < 12) return Error(400, "A jelszó legalább 12 karakter legyen.");
    if (store.GetUserByEmail(email) is not null) return Error(409, "Ezzel az e-mail-címmel már létezik fiók.");
    var user = store.CreateUser(email, displayName, HashPassword(input.Password));
    SetSessionCookie(context, CreateSession(store, user.Id));
    return Results.Json(new AuthResponse(user), statusCode: 201);
});
app.MapPost("/api/auth/login", (HttpContext context, LoginInput input) =>
{
    if (string.IsNullOrWhiteSpace(input.Email) || input.Password is null) return Error(400, "E-mail-cím és jelszó szükséges.");
    var account = store.GetUserByEmail(input.Email);
    if (account is null || !VerifyPassword(input.Password, account.PasswordHash)) return Error(401, "Hibás e-mail-cím vagy jelszó.");
    if (account.PasswordHash.Contains(':', StringComparison.Ordinal))
        store.UpdatePasswordHash(account.Id, HashPassword(input.Password));
    SetSessionCookie(context, CreateSession(store, account.Id));
    return Results.Json(new AuthResponse(new PublicUser(account.Id, account.Email, account.DisplayName, account.Role)));
});
app.MapPost("/api/auth/logout", (HttpContext context) =>
{
    var token = GetSessionToken(context);
    if (token is not null) store.DeleteSession(HashToken(token));
    context.Response.Cookies.Delete("stridelab_session", new CookieOptions { Path = "/", HttpOnly = true, SameSite = SameSiteMode.Strict });
    return Results.Json(new { message = "Sikeres kijelentkezés." });
});

app.MapPost("/api/promo/validate", (PromoInput input) =>
{
    var subtotal = input.Subtotal ?? 0;
    if (subtotal < 0) return Error(400, "Érvénytelen kosárérték.");
    var result = store.EvaluatePromo(input.Code, subtotal, out var error);
    return result is null ? Error(400, error ?? "Adj meg egy kuponkódot.") : Results.Json(result);
});
app.MapGet("/api/orders/track", (string? orderNumber, string? email) =>
{
    if (string.IsNullOrWhiteSpace(orderNumber) || !IsValidEmail(email)) return Error(400, "Add meg a rendelésszámot és a rendeléshez használt e-mail-címet.");
    var order = store.GetOrderByNumberAndEmail(orderNumber, email!);
    return order is null ? Error(404, "Nem található rendelés ezekkel az adatokkal.") : Results.Json(new { order });
});
app.MapGet("/api/orders", (HttpContext context) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A rendelések megtekintéséhez bejelentkezés szükséges.");
    var orders = user.Role == "admin" ? store.GetAllOrders() : store.GetOrdersByUser(user.Id, user.Email);
    return Results.Json(new { orders });
});
app.MapPost("/api/orders", (HttpContext context, OrderCreateInput input) =>
{
    var user = GetSessionUser(context, store);
    var name = input.CustomerName?.Trim() ?? "";
    var email = input.CustomerEmail?.Trim() ?? "";
    var phone = input.CustomerPhone?.Trim() ?? "";
    var postal = input.ShippingPostal?.Trim() ?? "";
    var city = input.ShippingCity?.Trim() ?? "";
    var address = input.ShippingAddress?.Trim() ?? "";
    if (name.Length == 0) return Error(400, "A megrendelő nevének megadása kötelező.");
    if (!IsValidEmail(email)) return Error(400, "Érvényes e-mail-cím megadása kötelező.");
    if (phone.Length == 0) return Error(400, "A telefonszám megadása kötelező.");
    if (!IsValidHungarianPhone(phone)) return Error(400, "Adj meg érvényes magyar telefonszámot, például: +36 30 123 4567.");
    if (postal.Length == 0 || city.Length == 0) return Error(400, "Az irányítószám és a város megadása kötelező.");
    if (address.Length < 4) return Error(400, "A szállítási cím vagy átvételi pont megadása kötelező.");
    if (input.Items is not { Count: > 0 }) return Error(400, "A kosár üres, legalább egy termék szükséges a rendeléshez.");
    var order = store.CreateOrder(input with { CustomerName = name, CustomerEmail = email, CustomerPhone = phone, ShippingPostal = postal, ShippingCity = city, ShippingAddress = address }, user?.Id);
    return Results.Json(new { order }, statusCode: 201);
});
app.MapPatch("/api/orders/{id:int}/status", (HttpContext context, int id, StatusInput input) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A művelethez bejelentkezés szükséges.");
    if (user.Role != "admin") return Error(403, "Ehhez a művelethez adminisztrátori jogosultság szükséges.");
    if (input.Status is not ("Új" or "Feldolgozás alatt" or "Kiszállítás alatt" or "Teljesítve" or "Törölve")) return Error(400, "Érvénytelen rendelési státusz.");
    var order = store.UpdateOrderStatus(id, input.Status);
    return order is null ? Error(404, "A rendelés nem található.") : Results.Json(new { order });
});

app.MapGet("/api/inquiries", (HttpContext context) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A művelethez bejelentkezés szükséges.");
    if (user.Role != "admin") return Error(403, "Ehhez a művelethez adminisztrátori jogosultság szükséges.");
    return Results.Json(new { inquiries = store.GetInquiries() });
});
app.MapPost("/api/inquiries", (InquiryInput input) =>
{
    var name = input.Name?.Trim() ?? "";
    var email = input.Email?.Trim() ?? "";
    var message = input.Message?.Trim() ?? "";
    if (name.Length == 0) return Error(400, "A név megadása kötelező.");
    if (!IsValidEmail(email)) return Error(400, "Adj meg érvényes e-mail-címet.");
    if (message.Length < 5) return Error(400, "Az üzenet legalább 5 karakter legyen.");
    var inquiry = store.CreateInquiry(name, email, input.Company ?? "", string.IsNullOrWhiteSpace(input.Topic) ? "Egyéni ajánlatkérés" : input.Topic.Trim(), message);
    return Results.Json(new { inquiry }, statusCode: 201);
});
app.MapPatch("/api/inquiries/{id:int}", (HttpContext context, int id, StatusInput input) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A művelethez bejelentkezés szükséges.");
    if (user.Role != "admin") return Error(403, "Ehhez a művelethez adminisztrátori jogosultság szükséges.");
    if (input.Status is not ("Új" or "Folyamatban" or "Megválaszolva")) return Error(400, "Érvénytelen ajánlatkérés-státusz.");
    var inquiry = store.UpdateInquiryStatus(id, input.Status);
    return inquiry is null ? Error(404, "Az ajánlatkérés nem található.") : Results.Json(new { inquiry });
});
app.MapPost("/api/newsletter", (NewsletterInput input) =>
{
    if (!IsValidEmail(input.Email)) return Error(400, "Adj meg egy érvényes e-mail-címet a feliratkozáshoz.");
    var (subscriber, created) = store.Subscribe(input.Email!);
    return Results.Json(new
    {
        subscriber,
        promoCode = "STRIDE10",
        message = created ? "Sikeres feliratkozás! Ajándék 10% kuponkódod: STRIDE10" : "Már feliratkoztál a StrideLab Futóklub hírlevelére. Kuponkódod: STRIDE10"
    }, statusCode: created ? 201 : 200);
});
app.MapGet("/api/admin/stats", (HttpContext context) =>
{
    var user = GetSessionUser(context, store);
    if (user is null) return Error(401, "A művelethez bejelentkezés szükséges.");
    if (user.Role != "admin") return Error(403, "Ehhez a művelethez adminisztrátori jogosultság szükséges.");
    return Results.Json(store.GetAdminStats());
});

app.MapMethods("/{**path}", ["GET", "HEAD"], async (HttpContext context, string? path) =>
{
    var requestPath = "/" + (path ?? "");
    if (requestPath.StartsWith("/api/", StringComparison.Ordinal)) return Error(404, "Az API-végpont nem található.");
    var staticFile = StaticFiles.Values.GetValueOrDefault(requestPath);
    if (staticFile is null && requestPath.StartsWith("/assets/", StringComparison.Ordinal))
        staticFile = requestPath[1..];
    if (staticFile is null) return Error(404, "Az oldal nem található.");

    var currentUser = GetSessionUser(context, store);
    if ((requestPath is "/admin" or "/admin.html") && currentUser?.Role != "admin")
    {
        context.Response.Redirect(currentUser is null ? "/admin/login" : "/account");
        return Results.Empty;
    }
    if ((requestPath is "/account" or "/account.html") && currentUser is null)
    {
        context.Response.Redirect($"/login?next={Uri.EscapeDataString(requestPath)}");
        return Results.Empty;
    }

    var fullPath = Path.GetFullPath(Path.Combine(staticRoot, staticFile));
    var rootPrefix = Path.GetFullPath(staticRoot) + Path.DirectorySeparatorChar;
    if (!fullPath.StartsWith(rootPrefix, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath))
        return Error(404, "Az oldal nem található.");
    context.Response.ContentType = Path.GetExtension(fullPath) switch
    {
        ".html" => "text/html; charset=utf-8", ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8",
        ".json" => "application/json; charset=utf-8", ".svg" => "image/svg+xml", ".png" => "image/png", _ => "application/octet-stream"
    };
    if (HttpMethods.IsHead(context.Request.Method)) return Results.Empty;
    await context.Response.SendFileAsync(fullPath);
    return Results.Empty;
});

var adminEmail = Environment.GetEnvironmentVariable("STRIDELAB_ADMIN_EMAIL")?.Trim().ToLowerInvariant();
var adminPassword = Environment.GetEnvironmentVariable("STRIDELAB_ADMIN_PASSWORD");
if (!string.IsNullOrEmpty(adminEmail) || !string.IsNullOrEmpty(adminPassword))
{
    if (string.IsNullOrEmpty(adminEmail) || string.IsNullOrEmpty(adminPassword) || adminPassword.Length < 12 || !IsValidEmail(adminEmail))
        throw new InvalidOperationException("Érvényes admin e-mail és legalább 12 karakteres jelszó szükséges a bootstrap fiókhoz.");
    var existingAdmin = store.GetUserByEmail(adminEmail);
    if (existingAdmin is not null)
    {
        if (existingAdmin.Role != "admin") store.SetUserRole(existingAdmin.Id, "admin");
    }
    else
    {
        store.CreateUser(adminEmail, Environment.GetEnvironmentVariable("STRIDELAB_ADMIN_DISPLAY_NAME") ?? "StrideLab admin", HashPassword(adminPassword), "admin");
        app.Logger.LogInformation("Bootstrap admin account created from environment settings.");
    }
}
store.DeleteExpiredSessions();
app.Logger.LogInformation("StrideLab C# REST backend listening at http://localhost:{Port}; SQLite database: {DatabasePath}", port, databasePath);
app.Run();

static IResult Error(int status, string message) => Results.Json(new { error = message }, statusCode: status);
static async Task WriteError(HttpContext context, int status, string message)
{
    context.Response.StatusCode = status;
    context.Response.ContentType = "application/json; charset=utf-8";
    await context.Response.WriteAsJsonAsync(new { error = message });
}
static bool IsValidEmail(string? email)
{
    if (string.IsNullOrWhiteSpace(email) || email.Length > 254) return false;
    try { return new MailAddress(email.Trim()).Address == email.Trim() && email.Contains('@') && email[(email.LastIndexOf('@') + 1)..].Contains('.'); }
    catch (FormatException) { return false; }
}
static bool IsValidHungarianPhone(string phone)
{
    var compact = new StringBuilder(phone.Length);
    foreach (var character in phone)
    {
        if (character is >= '0' and <= '9' || character == '+' && compact.Length == 0) compact.Append(character);
        else if (!char.IsWhiteSpace(character) && character is not ('(' or ')' or '.' or '-')) return false;
    }

    var normalized = compact.ToString();
    if (normalized.StartsWith("0036", StringComparison.Ordinal)) normalized = "+36" + normalized[4..];
    else if (normalized.StartsWith("06", StringComparison.Ordinal)) normalized = "+36" + normalized[2..];
    if (!normalized.StartsWith("+36", StringComparison.Ordinal)) return false;

    var nationalNumber = normalized[3..];
    return nationalNumber.Length is 8 or 9
        && nationalNumber[0] is >= '1' and <= '9'
        && nationalNumber.All(character => character is >= '0' and <= '9');
}

static string? ValidateShoe(ShoeInput input, Shoe? existing)
{
    var name = input.Name ?? existing?.Name;
    var brand = input.Brand ?? existing?.Brand;
    var category = input.Category ?? existing?.Category;
    var price = input.Price ?? existing?.Price;
    var oldPrice = input.OldPrice.ValueKind switch
    {
        JsonValueKind.Undefined => existing?.OldPrice,
        JsonValueKind.Null => null,
        JsonValueKind.Number => input.OldPrice.GetDecimal(),
        _ => decimal.MinValue
    };
    if (string.IsNullOrWhiteSpace(name)) return "A(z) name mező megadása kötelező.";
    if (string.IsNullOrWhiteSpace(brand)) return "A(z) brand mező megadása kötelező.";
    if (string.IsNullOrWhiteSpace(category)) return "A(z) category mező megadása kötelező.";
    if (price is null or <= 0 || decimal.Truncate(price.Value) != price.Value) return "Az ár pozitív egész szám legyen forintban.";
    if (oldPrice.HasValue && (decimal.Truncate(oldPrice.Value) != oldPrice.Value || oldPrice.Value <= price)) return "Az eredeti árnak magasabbnak kell lennie az akciós árnál.";
    if (input.Stock is < 0) return "A készlet nemnegatív egész szám legyen.";
    if (input.WeightG is <= 0) return "A súly pozitív egész szám legyen grammban.";
    if (input.DropMm is < 0 or > 30) return "A drop 0 és 30 mm közötti egész szám legyen.";
    if (!string.IsNullOrWhiteSpace(input.Image) && (!Uri.TryCreate(input.Image, UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https")))
        return "A kép URL-je csak érvényes HTTP vagy HTTPS cím lehet.";
    return null;
}

static PublicUser? GetSessionUser(HttpContext context, Store store)
{
    var token = GetSessionToken(context);
    return token is null ? null : store.GetUserBySession(HashToken(token));
}
static string? GetSessionToken(HttpContext context)
{
    var authorization = context.Request.Headers.Authorization.ToString();
    if (authorization.StartsWith("Bearer ", StringComparison.Ordinal)) return authorization[7..];
    return context.Request.Cookies.TryGetValue("stridelab_session", out var token) ? token : null;
}
static bool RequireAdmin(HttpContext context, Store store) => GetSessionUser(context, store)?.Role == "admin";
static string CreateSession(Store store, int userId)
{
    var token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    store.CreateSession(HashToken(token), userId, DateTimeOffset.UtcNow.AddHours(12));
    return token;
}
static void SetSessionCookie(HttpContext context, string token) => context.Response.Cookies.Append("stridelab_session", token, new CookieOptions
{
    Path = "/", HttpOnly = true, SameSite = SameSiteMode.Strict,
    Secure = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT") == "Production", MaxAge = TimeSpan.FromHours(12)
});
static string HashToken(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
static string HashPassword(string password) => new ScryptEncoder().Encode(password);
static bool VerifyPassword(string password, string stored)
{
    var encoder = new ScryptEncoder();
    if (stored.StartsWith("$s", StringComparison.Ordinal))
    {
        try { return encoder.Compare(password, stored); }
        catch (FormatException) { return false; }
        catch (ArgumentException) { return false; }
    }

    var split = stored.Split(':');
    if (split.Length != 2) return false;
    try
    {
        var salt = Convert.FromHexString(split[0]);
        var expected = Convert.FromHexString(split[1]);
        if (expected.Length != 64) return false;
        var compatibleHash = Convert.ToBase64String(expected.AsSpan(0, 32));
        var compatibleValue = $"$s2$16384$8$1${Convert.ToBase64String(salt)}${compatibleHash}";
        return encoder.Compare(password, compatibleValue);
    }
    catch (FormatException) { return false; }
    catch (ArgumentException) { return false; }
}

sealed record NewsletterInput(string? Email);

static class StaticFiles
{
    public static readonly Dictionary<string, string> Values = new(StringComparer.Ordinal)
    {
        ["/"] = "index.html", ["/index.html"] = "index.html", ["/about"] = "index.html", ["/about.html"] = "index.html",
        ["/login"] = "index.html", ["/login.html"] = "index.html", ["/admin/login"] = "index.html",
        ["/register"] = "index.html", ["/register.html"] = "index.html", ["/account"] = "index.html", ["/account.html"] = "index.html",
        ["/admin"] = "index.html", ["/admin.html"] = "index.html", ["/favicon.svg"] = "favicon.svg",
        ["/cipo_logo.png"] = "cipo_logo.png"
    };
}
