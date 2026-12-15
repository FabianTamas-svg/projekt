using System.Windows;

namespace StrideLab.Desktop;

public partial class AdminLoginWindow : Window
{
    public string Email => EmailBox.Text.Trim();
    public string Password => PasswordBox.Password;

    public AdminLoginWindow()
    {
        InitializeComponent();
        Loaded += (_, _) => EmailBox.Focus();
    }

    private void LoginBtn_Click(object sender, RoutedEventArgs e)
    {
        if (Email.Length == 0 || Password.Length == 0)
        {
            ErrorText.Text = "Add meg az e-mail-címet és a jelszót.";
            return;
        }
        DialogResult = true;
    }
}
