using System.Net.Http.Json;
using System.Text.Json;

const string apiUrl = "http://localhost:3000/api/shoes";
using var client = new HttpClient();

try
{
    var shoes = await client.GetFromJsonAsync<List<Shoe>>(apiUrl) ?? [];
    Console.WriteLine("====================================================================================");
    Console.WriteLine(" StrideLab Üzleti Termékkatalógus");
    Console.WriteLine("====================================================================================");
    Console.WriteLine($"{"SKU",-13} {"Modell",-24} {"Márka",-10} {"Készlet",8} {"Súly/Drop",12} {"Ért.",6} {"Ár",12}");
    Console.WriteLine(new string('-', 84));

    foreach (var shoe in shoes)
    {
        var sku = string.IsNullOrWhiteSpace(shoe.Sku) ? "-" : shoe.Sku;
        var spec = $"{shoe.WeightG}g/{shoe.DropMm}mm";
        var rating = $"★{shoe.Rating:0.0}";
        Console.WriteLine($"{sku,-13} {Truncate(shoe.Name, 24),-24} {Truncate(shoe.Brand, 10),-10} {shoe.Stock,5} db {spec,12} {rating,6} {shoe.Price,9:N0} Ft");
    }

    Console.WriteLine(new string('-', 84));
    if (shoes.Count > 0)
    {
        var totalStock = shoes.Sum(s => s.Stock);
        var lowStock = shoes.Count(s => s.Stock <= 5);
        var onSale = shoes.Count(s => s.OldPrice is > 0 && s.OldPrice > s.Price);
        var avgPrice = shoes.Average(s => s.Price);
        Console.WriteLine($"Összes modell: {shoes.Count} | Teljes raktárkészlet: {totalStock} pár | Alacsony készlet: {lowStock} | Akciós: {onSale} | Átlagár: {avgPrice:N0} Ft");
    }
}
catch (HttpRequestException)
{
    Console.WriteLine("A REST backend nem érhető el. Indítsd el: npm start");
}

static string Truncate(string value, int maxLength) =>
    value.Length <= maxLength ? value : value[..(maxLength - 1)] + "…";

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
    int WeightG = 270,
    int DropMm = 8,
    double Rating = 4.8);
