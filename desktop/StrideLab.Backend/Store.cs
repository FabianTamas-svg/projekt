using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace StrideLab.Backend;

public sealed class Store
{
    private static readonly int[] DefaultSizes = [38, 39, 40, 41, 42, 43, 44, 45];
    private readonly string connectionString;
    private readonly string seedPath;

    public Store(string databasePath, string seedPath)
    {
        var directory = Path.GetDirectoryName(databasePath);
        if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
        this.seedPath = seedPath;
        connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = databasePath,
            ForeignKeys = true,
            Pooling = true
        }.ToString();
        Initialize();
    }

    private SqliteConnection Open()
    {
        var connection = new SqliteConnection(connectionString);
        connection.Open();
        return connection;
    }

    private void Initialize()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            PRAGMA foreign_keys = ON;
            CREATE TABLE IF NOT EXISTS shoes (
              id TEXT PRIMARY KEY,
              id_type TEXT NOT NULL CHECK (id_type IN ('string', 'number')),
              name TEXT NOT NULL CHECK (length(trim(name)) > 0),
              brand TEXT NOT NULL CHECK (length(trim(brand)) > 0),
              category TEXT NOT NULL CHECK (length(trim(category)) > 0),
              gender TEXT NOT NULL DEFAULT '',
              description TEXT NOT NULL DEFAULT '',
              price INTEGER NOT NULL CHECK (typeof(price) = 'integer' AND price > 0),
              old_price INTEGER CHECK (old_price IS NULL OR (typeof(old_price) = 'integer' AND old_price > price)),
              image TEXT NOT NULL DEFAULT '',
              sku TEXT NOT NULL DEFAULT '',
              stock INTEGER NOT NULL DEFAULT 15 CHECK (typeof(stock) = 'integer' AND stock >= 0),
              sizes_json TEXT NOT NULL DEFAULT '[38,39,40,41,42,43,44,45]',
              surface TEXT NOT NULL DEFAULT 'Aszfalt',
              weight_g INTEGER NOT NULL DEFAULT 270,
              drop_mm INTEGER NOT NULL DEFAULT 8,
              cushioning TEXT NOT NULL DEFAULT 'Kiegyensúlyozott',
              badge TEXT NOT NULL DEFAULT '',
              rating REAL NOT NULL DEFAULT 4.8,
              review_count INTEGER NOT NULL DEFAULT 12,
              featured INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              email TEXT NOT NULL COLLATE NOCASE UNIQUE,
              display_name TEXT NOT NULL DEFAULT '',
              password_hash TEXT NOT NULL,
              role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS sessions (
              token_hash TEXT PRIMARY KEY,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              expires_at TEXT NOT NULL,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
            CREATE TABLE IF NOT EXISTS orders (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              order_number TEXT NOT NULL UNIQUE,
              user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
              customer_name TEXT NOT NULL,
              customer_email TEXT NOT NULL,
              customer_phone TEXT NOT NULL DEFAULT '',
              shipping_address TEXT NOT NULL,
              shipping_city TEXT NOT NULL DEFAULT '',
              shipping_postal TEXT NOT NULL DEFAULT '',
              shipping_method TEXT NOT NULL DEFAULT 'Házhozszállítás',
              payment_method TEXT NOT NULL DEFAULT 'Online bankkártya',
              promo_code TEXT NOT NULL DEFAULT '',
              subtotal INTEGER NOT NULL,
              discount_amount INTEGER NOT NULL DEFAULT 0,
              shipping_fee INTEGER NOT NULL DEFAULT 0,
              total INTEGER NOT NULL,
              status TEXT NOT NULL DEFAULT 'Új' CHECK (status IN ('Új', 'Feldolgozás alatt', 'Kiszállítás alatt', 'Teljesítve', 'Törölve')),
              note TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS order_items (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
              shoe_id TEXT NOT NULL,
              shoe_name TEXT NOT NULL,
              shoe_brand TEXT NOT NULL,
              shoe_image TEXT NOT NULL DEFAULT '',
              size INTEGER NOT NULL,
              quantity INTEGER NOT NULL CHECK (quantity > 0),
              unit_price INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(customer_email);
            CREATE TABLE IF NOT EXISTS inquiries (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              name TEXT NOT NULL,
              email TEXT NOT NULL,
              company TEXT NOT NULL DEFAULT '',
              topic TEXT NOT NULL DEFAULT 'Egyéni ajánlatkérés',
              message TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'Új' CHECK (status IN ('Új', 'Folyamatban', 'Megválaszolva')),
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS reviews (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              shoe_id TEXT NOT NULL REFERENCES shoes(id) ON DELETE CASCADE,
              author_name TEXT NOT NULL,
              rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
              comment TEXT NOT NULL,
              verified INTEGER NOT NULL DEFAULT 1,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS idx_reviews_shoe ON reviews(shoe_id);
            CREATE TABLE IF NOT EXISTS newsletter_subscribers (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              email TEXT NOT NULL COLLATE NOCASE UNIQUE,
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """;
        command.ExecuteNonQuery();
        EnsureShoeColumns(connection);
        SeedShoesIfEmpty(connection);
        SeedReviewsIfEmpty(connection);
    }

    private static void EnsureShoeColumns(SqliteConnection connection)
    {
        var columns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using (var command = connection.CreateCommand())
        {
            command.CommandText = "PRAGMA table_info(shoes)";
            using var reader = command.ExecuteReader();
            while (reader.Read()) columns.Add(reader.GetString(1));
        }

        var missing = new (string Name, string Definition)[]
        {
            ("sku", "TEXT NOT NULL DEFAULT ''"),
            ("stock", "INTEGER NOT NULL DEFAULT 15"),
            ("sizes_json", "TEXT NOT NULL DEFAULT '[38,39,40,41,42,43,44,45]'"),
            ("surface", "TEXT NOT NULL DEFAULT 'Aszfalt'"),
            ("weight_g", "INTEGER NOT NULL DEFAULT 270"),
            ("drop_mm", "INTEGER NOT NULL DEFAULT 8"),
            ("cushioning", "TEXT NOT NULL DEFAULT 'Kiegyensúlyozott'"),
            ("badge", "TEXT NOT NULL DEFAULT ''"),
            ("rating", "REAL NOT NULL DEFAULT 4.8"),
            ("review_count", "INTEGER NOT NULL DEFAULT 12"),
            ("featured", "INTEGER NOT NULL DEFAULT 0")
        };
        foreach (var column in missing)
        {
            if (columns.Contains(column.Name)) continue;
            using var command = connection.CreateCommand();
            command.CommandText = $"ALTER TABLE shoes ADD COLUMN {column.Name} {column.Definition}";
            command.ExecuteNonQuery();
        }
    }

    private void SeedShoesIfEmpty(SqliteConnection connection)
    {
        using (var count = connection.CreateCommand())
        {
            count.CommandText = "SELECT COUNT(*) FROM shoes";
            if (Convert.ToInt64(count.ExecuteScalar(), CultureInfo.InvariantCulture) > 0) return;
        }
        if (!File.Exists(seedPath)) return;

        using var document = JsonDocument.Parse(File.ReadAllText(seedPath));
        if (!document.RootElement.TryGetProperty("shoes", out var shoes) || shoes.ValueKind != JsonValueKind.Array) return;
        using var transaction = connection.BeginTransaction();
        foreach (var item in shoes.EnumerateArray())
        {
            var input = JsonSerializer.Deserialize<ShoeInput>(item.GetRawText(), JsonOptions) ?? new ShoeInput();
            var idElement = item.TryGetProperty("id", out var value) ? value : default;
            InsertShoe(connection, transaction, input, idElement);
        }
        transaction.Commit();
    }

    private void SeedReviewsIfEmpty(SqliteConnection connection)
    {
        using var count = connection.CreateCommand();
        count.CommandText = "SELECT COUNT(*) FROM reviews";
        if (Convert.ToInt64(count.ExecuteScalar(), CultureInfo.InvariantCulture) > 0) return;

        var reviews = new (string ShoeId, string Author, int Rating, string Comment)[]
        {
            ("1", "Kovács Bence", 5, "Hetente 40-50 km-t futok benne aszfalton, elképesztő az energia-visszaadása és 400 km után is tartja a formáját."),
            ("1", "Szabó Eszter", 5, "Nagyon kényelmes a felsőrésze, már az első futáson sem törte fel a lábam. Gyors kiszállítás!"),
            ("2", "Tóth Gergely", 5, "A legjobb párnázott edzőcipőm, hosszú hétvégi futásokon kíméli a térdemet."),
            ("3", "Nagy Anna", 5, "Pehelykönnyű, szinte észre sem veszem a lábamon. Félmaratonra tökéletes választás."),
            ("4", "Horváth Márton", 5, "Enyhe pronációra kerestem stabil cipőt, a Gel-Kayano 30 minden várakozásomat felülmúlta."),
            ("5", "Varga Dóra", 5, "Kiváló ár-érték arány, mindennapi kocogáshoz és tempóhoz is szuper."),
            ("6", "Molnár Ádám", 5, "A PWRRUN+ hab nagyon puha még kemény betonon is, szuper az illeszkedése.")
        };
        foreach (var review in reviews)
        {
            using var command = connection.CreateCommand();
            command.CommandText = "INSERT INTO reviews (shoe_id, author_name, rating, comment, verified) SELECT $shoeId, $author, $rating, $comment, 1 WHERE EXISTS (SELECT 1 FROM shoes WHERE id = $shoeId)";
            Add(command, ("$shoeId", review.ShoeId), ("$author", review.Author), ("$rating", review.Rating), ("$comment", review.Comment));
            command.ExecuteNonQuery();
        }
    }

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public List<Shoe> GetShoes()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM shoes ORDER BY rowid";
        using var reader = command.ExecuteReader();
        var result = new List<Shoe>();
        while (reader.Read()) result.Add(ReadShoe(reader));
        return result;
    }

    public Shoe? GetShoe(string id)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM shoes WHERE id = $id";
        Add(command, ("$id", id));
        using var reader = command.ExecuteReader();
        return reader.Read() ? ReadShoe(reader) : null;
    }

    public Shoe CreateShoe(ShoeInput input)
    {
        using var connection = Open();
        var id = InsertShoe(connection, null, input, input.Id);
        return GetShoe(id)!;
    }

    private static string InsertShoe(SqliteConnection connection, SqliteTransaction? transaction, ShoeInput input, JsonElement idValue)
    {
        var id = idValue.ValueKind switch
        {
            JsonValueKind.String => idValue.GetString()!,
            JsonValueKind.Number => idValue.ToString(),
            _ => Guid.NewGuid().ToString()
        };
        var idType = idValue.ValueKind == JsonValueKind.Number ? "number" : "string";
        var name = input.Name?.Trim() ?? "";
        var brand = input.Brand?.Trim() ?? "";
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = """
            INSERT INTO shoes (id, id_type, name, brand, category, gender, description, price, old_price, image, sku, stock, sizes_json, surface, weight_g, drop_mm, cushioning, badge, rating, review_count, featured)
            VALUES ($id, $idType, $name, $brand, $category, $gender, $description, $price, $oldPrice, $image, $sku, $stock, $sizes, $surface, $weight, $drop, $cushioning, $badge, $rating, $reviewCount, $featured)
            """;
        Add(command,
            ("$id", id), ("$idType", idType), ("$name", name), ("$brand", brand),
            ("$category", input.Category?.Trim() ?? ""), ("$gender", input.Gender ?? ""),
            ("$description", input.Description ?? ""), ("$price", input.Price ?? 1),
            ("$oldPrice", InputOldPrice(input)), ("$image", input.Image ?? ""),
            ("$sku", string.IsNullOrWhiteSpace(input.Sku) ? GenerateSku(brand, name) : input.Sku.Trim()),
            ("$stock", input.Stock is >= 0 ? input.Stock : 15),
            ("$sizes", JsonSerializer.Serialize(NormalizeSizes(input.Sizes))),
            ("$surface", string.IsNullOrWhiteSpace(input.Surface) ? "Aszfalt" : input.Surface.Trim()),
            ("$weight", input.WeightG is > 0 ? input.WeightG : 270),
            ("$drop", input.DropMm is >= 0 ? input.DropMm : 8),
            ("$cushioning", string.IsNullOrWhiteSpace(input.Cushioning) ? "Kiegyensúlyozott" : input.Cushioning.Trim()),
            ("$badge", input.Badge?.Trim() ?? ""), ("$rating", input.Rating ?? 4.8),
            ("$reviewCount", input.ReviewCount ?? 12), ("$featured", input.Featured == true ? 1 : 0));
        command.ExecuteNonQuery();
        return id;
    }

    public Shoe UpdateShoe(string id, ShoeInput input)
    {
        var existing = GetShoe(id) ?? throw new InvalidOperationException("A termék nem található.");
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            UPDATE shoes SET name=$name, brand=$brand, category=$category, gender=$gender, description=$description,
              price=$price, old_price=$oldPrice, image=$image, sku=$sku, stock=$stock, sizes_json=$sizes,
              surface=$surface, weight_g=$weight, drop_mm=$drop, cushioning=$cushioning, badge=$badge, featured=$featured
            WHERE id=$id
            """;
        Add(command,
            ("$id", id), ("$name", input.Name ?? existing.Name), ("$brand", input.Brand ?? existing.Brand),
            ("$category", input.Category ?? existing.Category), ("$gender", input.Gender ?? existing.Gender),
            ("$description", input.Description ?? existing.Description), ("$price", input.Price ?? existing.Price),
            ("$oldPrice", InputOldPrice(input, existing.OldPrice)), ("$image", input.Image ?? existing.Image),
            ("$sku", input.Sku is null ? existing.Sku : string.IsNullOrWhiteSpace(input.Sku) ? GenerateSku(input.Brand ?? existing.Brand, input.Name ?? existing.Name) : input.Sku.Trim()),
            ("$stock", input.Stock is >= 0 ? input.Stock : existing.Stock),
            ("$sizes", JsonSerializer.Serialize(input.Sizes is null ? existing.Sizes : NormalizeSizes(input.Sizes))),
            ("$surface", input.Surface ?? existing.Surface), ("$weight", input.WeightG is > 0 ? input.WeightG : existing.WeightG),
            ("$drop", input.DropMm is >= 0 ? input.DropMm : existing.DropMm), ("$cushioning", input.Cushioning ?? existing.Cushioning),
            ("$badge", input.Badge ?? existing.Badge), ("$featured", input.Featured is null ? (existing.Featured ? 1 : 0) : input.Featured.Value ? 1 : 0));
        command.ExecuteNonQuery();
        return GetShoe(id)!;
    }

    public Shoe? DeleteShoe(string id)
    {
        var shoe = GetShoe(id);
        if (shoe is null) return null;
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "DELETE FROM shoes WHERE id=$id";
        Add(command, ("$id", id));
        command.ExecuteNonQuery();
        return shoe;
    }

    private static Shoe ReadShoe(SqliteDataReader reader)
    {
        var id = reader.GetString(reader.GetOrdinal("id"));
        var idType = reader.GetString(reader.GetOrdinal("id_type"));
        var name = Text(reader, "name");
        var brand = Text(reader, "brand");
        var sku = Text(reader, "sku");
        if (string.IsNullOrWhiteSpace(sku)) sku = GenerateSku(brand, name);
        decimal? oldPrice = reader.IsDBNull(reader.GetOrdinal("old_price")) ? null : reader.GetDecimal(reader.GetOrdinal("old_price"));
        int[] sizes;
        try { sizes = NormalizeSizes(JsonSerializer.Deserialize<int[]>(Text(reader, "sizes_json"))); }
        catch (JsonException) { sizes = DefaultSizes; }
        return new Shoe(
            idType == "number" && long.TryParse(id, out var number) ? number : id,
            sku, name, brand, Text(reader, "category"), Text(reader, "gender"), Text(reader, "description"),
            reader.GetDecimal(reader.GetOrdinal("price")), oldPrice, Int(reader, "stock", 15), sizes,
            Text(reader, "surface", "Aszfalt"), Int(reader, "weight_g", 270), Int(reader, "drop_mm", 8),
            Text(reader, "cushioning", "Kiegyensúlyozott"), Text(reader, "badge"),
            Double(reader, "rating", 4.8), Int(reader, "review_count", 12), Int(reader, "featured", 0) != 0,
            Text(reader, "image"));
    }

    private static UserAccount ReadUser(SqliteDataReader reader) => new(
        Int(reader, "id"), Text(reader, "email"), Text(reader, "display_name"), Text(reader, "role"), Text(reader, "password_hash"));

    public UserAccount? GetUserByEmail(string email)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM users WHERE email=$email COLLATE NOCASE";
        Add(command, ("$email", email.Trim().ToLowerInvariant()));
        using var reader = command.ExecuteReader();
        return reader.Read() ? ReadUser(reader) : null;
    }

    public PublicUser? GetUserById(int id)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT id,email,display_name,role FROM users WHERE id=$id";
        Add(command, ("$id", id));
        using var reader = command.ExecuteReader();
        return reader.Read() ? new PublicUser(reader.GetInt32(0), reader.GetString(1), reader.GetString(2), reader.GetString(3)) : null;
    }

    public PublicUser CreateUser(string email, string displayName, string passwordHash, string role = "user")
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO users (email,display_name,password_hash,role) VALUES ($email,$name,$hash,$role)";
        Add(command, ("$email", email.Trim().ToLowerInvariant()), ("$name", displayName.Trim()), ("$hash", passwordHash), ("$role", role));
        command.ExecuteNonQuery();
        return GetUserById(Convert.ToInt32(Scalar(connection, null, "SELECT last_insert_rowid()"), CultureInfo.InvariantCulture))!;
    }

    public void SetUserRole(int id, string role) => Execute("UPDATE users SET role=$role WHERE id=$id", ("$role", role), ("$id", id));
    public PublicUser? UpdateUserProfile(int id, string name)
    {
        Execute("UPDATE users SET display_name=$name WHERE id=$id", ("$name", name.Trim()), ("$id", id));
        return GetUserById(id);
    }
    public void UpdatePasswordHash(int id, string hash) => Execute("UPDATE users SET password_hash=$hash WHERE id=$id", ("$hash", hash), ("$id", id));

    public void CreateSession(string tokenHash, int userId, DateTimeOffset expiresAt) =>
        Execute("INSERT INTO sessions (token_hash,user_id,expires_at) VALUES ($hash,$id,$expires)",
            ("$hash", tokenHash), ("$id", userId), ("$expires", expiresAt.ToString("O", CultureInfo.InvariantCulture)));

    public PublicUser? GetUserBySession(string tokenHash)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT users.id,users.email,users.display_name,users.role FROM sessions
            JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=$hash AND sessions.expires_at>$now
            """;
        Add(command, ("$hash", tokenHash), ("$now", DateTimeOffset.UtcNow.ToString("O", CultureInfo.InvariantCulture)));
        using var reader = command.ExecuteReader();
        return reader.Read() ? new PublicUser(reader.GetInt32(0), reader.GetString(1), reader.GetString(2), reader.GetString(3)) : null;
    }

    public void DeleteSession(string tokenHash) => Execute("DELETE FROM sessions WHERE token_hash=$hash", ("$hash", tokenHash));
    public void DeleteExpiredSessions() => Execute("DELETE FROM sessions WHERE expires_at<=$now", ("$now", DateTimeOffset.UtcNow.ToString("O", CultureInfo.InvariantCulture)));

    public PromoResult? EvaluatePromo(string? code, decimal subtotal, out string? error)
    {
        error = null;
        var normalized = code?.Trim().ToUpperInvariant() ?? "";
        if (normalized.Length == 0) { error = "Adj meg egy kuponkódot."; return null; }
        var (percent, value, minimum, label) = normalized switch
        {
            "STRIDE10" => (10, 0m, 0m, "10% Futóklub kedvezmény"),
            "MARATON15" => (15, 0m, 60000m, "15% Maraton kedvezmény (60 000 Ft felett)"),
            "VIP5000" => (0, 5000m, 40000m, "5 000 Ft azonnali kupon (40 000 Ft felett)"),
            _ => (-1, 0m, 0m, "")
        };
        if (percent < 0) { error = "Érvénytelen vagy lejárt kuponkód."; return null; }
        if (subtotal < minimum)
        {
            error = $"A(z) {normalized} kupon legalább {minimum.ToString("N0", CultureInfo.GetCultureInfo("hu-HU"))} Ft rendelési értéktől érvényes.";
            return null;
        }
        var discount = percent > 0 ? decimal.Round(subtotal * percent / 100, 0, MidpointRounding.AwayFromZero) : Math.Min(value, subtotal);
        return new PromoResult(true, normalized, discount, label);
    }

    public Order CreateOrder(OrderCreateInput input, int? userId)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        try
        {
            decimal subtotal = 0;
            var resolved = new List<(Shoe Shoe, int Size, int Quantity)>();
            foreach (var item in input.Items ?? [])
            {
                var shoe = GetShoeInTransaction(connection, transaction, item.ShoeId ?? "");
                if (shoe is null) throw new ApiException(400, $"A kosárban lévő termék (ID: {item.ShoeId}) már nem érhető el.");
                var quantity = item.Quantity ?? 0;
                var size = item.Size ?? 0;
                if (quantity is < 1 or > 20) throw new ApiException(400, "A termék darabszáma 1 és 20 között lehet.");
                if (!shoe.Sizes.Contains(size)) throw new ApiException(400, $"A(z) {shoe.Name} modellnél a(z) EU {size} méret jelenleg nem választható.");
                if (shoe.Stock < quantity) throw new ApiException(400, $"A(z) {shoe.Name} modellből jelenleg csak {shoe.Stock} pár van raktáron.");
                subtotal += shoe.Price * quantity;
                resolved.Add((shoe, size, quantity));
            }

            foreach (var group in resolved.GroupBy(line => line.Shoe.Id.ToString(), StringComparer.Ordinal))
            {
                var shoe = group.First().Shoe;
                var requested = group.Sum(line => line.Quantity);
                if (requested > shoe.Stock)
                    throw new ApiException(400, $"A(z) {shoe.Name} modellből jelenleg csak {shoe.Stock} pár van raktáron.");
            }

            var discount = 0m;
            var promoCode = "";
            if (!string.IsNullOrWhiteSpace(input.PromoCode))
            {
                var promo = EvaluatePromo(input.PromoCode, subtotal, out var error);
                if (promo is null) throw new ApiException(400, error ?? "Érvénytelen kuponkód.");
                discount = promo.DiscountAmount;
                promoCode = promo.Code;
            }

            var discounted = Math.Max(0, subtotal - discount);
            var shippingMethod = input.ShippingMethod is "Házhozszállítás" or "Csomagautomata" or "Személyes átvétel" ? input.ShippingMethod : "Házhozszállítás";
            var paymentMethod = input.PaymentMethod is "Online bankkártya" or "Utánvét" or "Céges átutalás" ? input.PaymentMethod : "Online bankkártya";
            var shipping = shippingMethod == "Személyes átvétel" || discounted >= 35000 ? 0m : 1990m;
            var total = discounted + shipping;
            var orderNumber = $"SL-{DateTime.Now.Year}-{RandomNumberGenerator.GetInt32(100000, 1000000)}";

            using (var command = connection.CreateCommand())
            {
                command.Transaction = transaction;
                command.CommandText = """
                    INSERT INTO orders (order_number,user_id,customer_name,customer_email,customer_phone,shipping_address,shipping_city,shipping_postal,shipping_method,payment_method,promo_code,subtotal,discount_amount,shipping_fee,total,status,note)
                    VALUES ($number,$userId,$name,$email,$phone,$address,$city,$postal,$shipping,$payment,$promo,$subtotal,$discount,$fee,$total,'Új',$note)
                    """;
                Add(command, ("$number", orderNumber), ("$userId", userId), ("$name", input.CustomerName!.Trim()),
                    ("$email", input.CustomerEmail!.Trim().ToLowerInvariant()), ("$phone", input.CustomerPhone!.Trim()),
                    ("$address", input.ShippingAddress!.Trim()), ("$city", input.ShippingCity!.Trim()), ("$postal", input.ShippingPostal!.Trim()),
                    ("$shipping", shippingMethod), ("$payment", paymentMethod), ("$promo", promoCode),
                    ("$subtotal", subtotal), ("$discount", discount), ("$fee", shipping), ("$total", total), ("$note", input.Note?.Trim() ?? ""));
                command.ExecuteNonQuery();
            }
            var orderId = Convert.ToInt32(Scalar(connection, transaction, "SELECT last_insert_rowid()"), CultureInfo.InvariantCulture);
            foreach (var line in resolved)
            {
                using var insert = connection.CreateCommand();
                insert.Transaction = transaction;
                insert.CommandText = "INSERT INTO order_items (order_id,shoe_id,shoe_name,shoe_brand,shoe_image,size,quantity,unit_price) VALUES ($order,$shoe,$name,$brand,$image,$size,$quantity,$price)";
                Add(insert, ("$order", orderId), ("$shoe", line.Shoe.Id.ToString()!), ("$name", line.Shoe.Name), ("$brand", line.Shoe.Brand),
                    ("$image", line.Shoe.Image), ("$size", line.Size), ("$quantity", line.Quantity), ("$price", line.Shoe.Price));
                insert.ExecuteNonQuery();
                using var update = connection.CreateCommand();
                update.Transaction = transaction;
                update.CommandText = "UPDATE shoes SET stock=stock-$quantity WHERE id=$id";
                Add(update, ("$quantity", line.Quantity), ("$id", line.Shoe.Id.ToString()!));
                update.ExecuteNonQuery();
            }
            transaction.Commit();
            return GetOrder(orderId)!;
        }
        catch
        {
            transaction.Rollback();
            throw;
        }
    }

    public List<Order> GetAllOrders() => GetOrders("SELECT * FROM orders ORDER BY id DESC");
    public List<Order> GetOrdersByUser(int userId, string email) => GetOrders("SELECT * FROM orders WHERE user_id=$id OR lower(customer_email)=lower($email) ORDER BY id DESC", ("$id", userId), ("$email", email));
    public Order? GetOrderByNumberAndEmail(string number, string email)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM orders WHERE upper(order_number)=upper($number) AND lower(customer_email)=lower($email)";
        Add(command, ("$number", number.Trim()), ("$email", email.Trim()));
        Order? order;
        using (var reader = command.ExecuteReader())
            order = reader.Read() ? ReadOrder(reader) : null;
        return order is null ? null : order with { Items = GetOrderItems(connection, order.Id) };
    }
    public Order? GetOrder(int id) => GetOrders("SELECT * FROM orders WHERE id=$id", ("$id", id)).FirstOrDefault();

    public Order? UpdateOrderStatus(int id, string status)
    {
        var changed = Execute("UPDATE orders SET status=$status WHERE id=$id", ("$status", status), ("$id", id));
        return changed == 0 ? null : GetOrder(id);
    }

    private List<Order> GetOrders(string sql, params (string Name, object? Value)[] parameters)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        Add(command, parameters);
        var orders = new List<Order>();
        using (var reader = command.ExecuteReader())
        {
            while (reader.Read()) orders.Add(ReadOrder(reader));
        }

        for (var index = 0; index < orders.Count; index++)
            orders[index] = orders[index] with { Items = GetOrderItems(connection, orders[index].Id) };
        return orders;
    }

    private static Order ReadOrder(SqliteDataReader reader) => new(
        Int(reader, "id"), Text(reader, "order_number"), NullableInt(reader, "user_id"),
        Text(reader, "customer_name"), Text(reader, "customer_email"), Text(reader, "customer_phone"),
        Text(reader, "shipping_address"), Text(reader, "shipping_city"), Text(reader, "shipping_postal"),
        Text(reader, "shipping_method"), Text(reader, "payment_method"), Text(reader, "promo_code"),
        Decimal(reader, "subtotal"), Decimal(reader, "discount_amount"), Decimal(reader, "shipping_fee"),
        Decimal(reader, "total"), Text(reader, "status"), Text(reader, "note"), Text(reader, "created_at"), []);

    private static List<OrderItem> GetOrderItems(SqliteConnection connection, int id)
    {
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM order_items WHERE order_id=$id ORDER BY id";
        Add(command, ("$id", id));
        using var reader = command.ExecuteReader();
        var items = new List<OrderItem>();
        while (reader.Read())
            items.Add(new OrderItem(Int(reader, "id"), Text(reader, "shoe_id"), Text(reader, "shoe_name"), Text(reader, "shoe_brand"),
                Text(reader, "shoe_image"), Int(reader, "size"), Int(reader, "quantity"), Decimal(reader, "unit_price")));
        return items;
    }

    private Shoe? GetShoeInTransaction(SqliteConnection connection, SqliteTransaction transaction, string id)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = "SELECT * FROM shoes WHERE id=$id";
        Add(command, ("$id", id));
        using var reader = command.ExecuteReader();
        return reader.Read() ? ReadShoe(reader) : null;
    }

    public Inquiry CreateInquiry(string name, string email, string company, string topic, string message)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "INSERT INTO inquiries (name,email,company,topic,message) VALUES ($name,$email,$company,$topic,$message)";
        Add(command, ("$name", name.Trim()), ("$email", email.Trim().ToLowerInvariant()), ("$company", company.Trim()), ("$topic", topic.Trim()), ("$message", message.Trim()));
        command.ExecuteNonQuery();
        var id = Convert.ToInt32(Scalar(connection, null, "SELECT last_insert_rowid()"), CultureInfo.InvariantCulture);
        return GetInquiries().First(item => item.Id == id);
    }

    public List<Inquiry> GetInquiries()
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT * FROM inquiries ORDER BY id DESC";
        using var reader = command.ExecuteReader();
        var items = new List<Inquiry>();
        while (reader.Read()) items.Add(ReadInquiry(reader));
        return items;
    }

    public Inquiry? UpdateInquiryStatus(int id, string status)
    {
        if (Execute("UPDATE inquiries SET status=$status WHERE id=$id", ("$status", status), ("$id", id)) == 0) return null;
        return GetInquiries().FirstOrDefault(item => item.Id == id);
    }

    public ReviewList GetReviews(string shoeId)
    {
        var shoe = GetShoe(shoeId);
        if (shoe is null) throw new ApiException(404, "A termék nem található.");
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = "SELECT id,shoe_id,author_name,rating,comment,verified,created_at FROM reviews WHERE shoe_id=$id ORDER BY id DESC";
        Add(command, ("$id", shoeId));
        using var reader = command.ExecuteReader();
        var reviews = new List<Review>();
        while (reader.Read()) reviews.Add(ReadReview(reader));
        return new ReviewList(shoe.Rating, shoe.ReviewCount, reviews);
    }

    public (Review Review, Shoe Shoe) CreateReview(string shoeId, string authorName, int rating, string comment, bool verified)
    {
        using var connection = Open();
        using var transaction = connection.BeginTransaction();
        using (var insert = connection.CreateCommand())
        {
            insert.Transaction = transaction;
            insert.CommandText = "INSERT INTO reviews (shoe_id,author_name,rating,comment,verified) VALUES ($shoe,$author,$rating,$comment,$verified)";
            Add(insert, ("$shoe", shoeId), ("$author", authorName.Trim()), ("$rating", rating), ("$comment", comment.Trim()), ("$verified", verified ? 1 : 0));
            insert.ExecuteNonQuery();
        }
        var id = Convert.ToInt32(Scalar(connection, transaction, "SELECT last_insert_rowid()"), CultureInfo.InvariantCulture);
        using (var update = connection.CreateCommand())
        {
            update.Transaction = transaction;
            update.CommandText = "UPDATE shoes SET rating=(SELECT ROUND(AVG(rating),1) FROM reviews WHERE shoe_id=$shoe), review_count=(SELECT COUNT(*) FROM reviews WHERE shoe_id=$shoe) WHERE id=$shoe";
            Add(update, ("$shoe", shoeId));
            update.ExecuteNonQuery();
        }
        transaction.Commit();
        using var read = connection.CreateCommand();
        read.CommandText = "SELECT id,shoe_id,author_name,rating,comment,verified,created_at FROM reviews WHERE id=$id";
        Add(read, ("$id", id));
        using var reader = read.ExecuteReader();
        reader.Read();
        var review = ReadReview(reader);
        return (review, GetShoe(shoeId)!);
    }

    public (NewsletterSubscriber Subscriber, bool Created) Subscribe(string email)
    {
        var normalized = email.Trim().ToLowerInvariant();
        using var connection = Open();
        using (var find = connection.CreateCommand())
        {
            find.CommandText = "SELECT id,email,created_at FROM newsletter_subscribers WHERE email=$email COLLATE NOCASE";
            Add(find, ("$email", normalized));
            using var reader = find.ExecuteReader();
            if (reader.Read()) return (new NewsletterSubscriber(Int(reader, "id"), Text(reader, "email"), Text(reader, "created_at"), true), false);
        }
        using (var insert = connection.CreateCommand())
        {
            insert.CommandText = "INSERT INTO newsletter_subscribers (email) VALUES ($email)";
            Add(insert, ("$email", normalized));
            insert.ExecuteNonQuery();
        }
        using var get = connection.CreateCommand();
        get.CommandText = "SELECT id,email,created_at FROM newsletter_subscribers WHERE email=$email";
        Add(get, ("$email", normalized));
        using var result = get.ExecuteReader();
        result.Read();
        return (new NewsletterSubscriber(Int(result, "id"), Text(result, "email"), Text(result, "created_at"), false), true);
    }

    public AdminStats GetAdminStats()
    {
        var revenue = Convert.ToDecimal(Scalar("SELECT COALESCE(SUM(total),0) FROM orders WHERE status!='Törölve'"), CultureInfo.InvariantCulture);
        var orders = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM orders WHERE status!='Törölve'"), CultureInfo.InvariantCulture);
        var active = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM orders WHERE status IN ('Új','Feldolgozás alatt','Kiszállítás alatt')"), CultureInfo.InvariantCulture);
        var low = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM shoes WHERE stock<=5"), CultureInfo.InvariantCulture);
        var totalShoes = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM shoes"), CultureInfo.InvariantCulture);
        var inquiries = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM inquiries WHERE status!='Megválaszolva'"), CultureInfo.InvariantCulture);
        var subscribers = Convert.ToInt32(Scalar("SELECT COUNT(*) FROM newsletter_subscribers"), CultureInfo.InvariantCulture);
        return new AdminStats(revenue, orders, active, low, totalShoes, inquiries, subscribers);
    }

    private int Execute(string sql, params (string Name, object? Value)[] values)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        Add(command, values);
        return command.ExecuteNonQuery();
    }

    private object? Scalar(string sql)
    {
        using var connection = Open();
        using var command = connection.CreateCommand();
        command.CommandText = sql;
        return command.ExecuteScalar();
    }

    private static object? Scalar(SqliteConnection connection, SqliteTransaction? transaction, string sql)
    {
        using var command = connection.CreateCommand();
        command.Transaction = transaction;
        command.CommandText = sql;
        return command.ExecuteScalar();
    }

    private static void Add(SqliteCommand command, params (string Name, object? Value)[] parameters)
    {
        foreach (var (name, value) in parameters)
            command.Parameters.AddWithValue(name, value ?? DBNull.Value);
    }

    private static string Text(SqliteDataReader reader, string name, string fallback = "")
    {
        var index = reader.GetOrdinal(name);
        return reader.IsDBNull(index) ? fallback : Convert.ToString(reader.GetValue(index), CultureInfo.InvariantCulture) ?? fallback;
    }
    private static int Int(SqliteDataReader reader, string name, int fallback = 0) =>
        reader.IsDBNull(reader.GetOrdinal(name)) ? fallback : Convert.ToInt32(reader.GetValue(reader.GetOrdinal(name)), CultureInfo.InvariantCulture);
    private static int? NullableInt(SqliteDataReader reader, string name) => reader.IsDBNull(reader.GetOrdinal(name)) ? null : Int(reader, name);
    private static double Double(SqliteDataReader reader, string name, double fallback = 0) =>
        reader.IsDBNull(reader.GetOrdinal(name)) ? fallback : Convert.ToDouble(reader.GetValue(reader.GetOrdinal(name)), CultureInfo.InvariantCulture);
    private static decimal Decimal(SqliteDataReader reader, string name) =>
        reader.IsDBNull(reader.GetOrdinal(name)) ? 0 : Convert.ToDecimal(reader.GetValue(reader.GetOrdinal(name)), CultureInfo.InvariantCulture);

    private static Inquiry ReadInquiry(SqliteDataReader reader) => new(Int(reader, "id"), Text(reader, "name"), Text(reader, "email"),
        Text(reader, "company"), Text(reader, "topic"), Text(reader, "message"), Text(reader, "status"), Text(reader, "created_at"));
    private static Review ReadReview(SqliteDataReader reader) => new(Int(reader, "id"), Text(reader, "shoe_id"), Text(reader, "author_name"),
        Int(reader, "rating"), Text(reader, "comment"), Int(reader, "verified"), Text(reader, "created_at"));

    private static decimal? InputOldPrice(ShoeInput input, decimal? existing = null) => input.OldPrice.ValueKind switch
    {
        JsonValueKind.Undefined => existing,
        JsonValueKind.Null => null,
        JsonValueKind.Number => input.OldPrice.GetDecimal(),
        _ => existing
    };

    private static int[] NormalizeSizes(int[]? sizes)
    {
        var normalized = sizes?.Where(size => size is >= 34 and <= 50).Distinct().ToArray() ?? [];
        return normalized.Length > 0 ? normalized : DefaultSizes;
    }

    private static string GenerateSku(string brand, string name)
    {
        static string Code(string value, int length) => Regex.Replace(value, "[^a-z0-9]", "", RegexOptions.IgnoreCase).ToUpperInvariant() is { Length: > 0 } code ? code[..Math.Min(code.Length, length)] : "SL";
        return $"SL-{Code(brand, 2)}-{Code(name, 4)}";
    }
}

public sealed record UserAccount(int Id, string Email, string DisplayName, string Role, string PasswordHash);
public sealed class ApiException(int statusCode, string message) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}
