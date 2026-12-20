using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
static class DchStart {
  [STAThread]
  static void Main() {
    try {
      string folder = AppDomain.CurrentDomain.BaseDirectory;
      string node = Path.Combine(folder, @"node\node.exe");
      string script = Path.Combine(folder, "first-run.cjs");
      if (!File.Exists(node) || !File.Exists(script))
        throw new InvalidOperationException("Распакуйте весь ZIP, а не только DCH Goose.exe.");
      var start = new ProcessStartInfo(node, "\"" + script + "\"") {
        WorkingDirectory = folder, UseShellExecute = false, CreateNoWindow = true
      };
      using (var child = Process.Start(start)) {
        if (!child.WaitForExit(40000))
          throw new InvalidOperationException("Goose не запустился. Повторите запуск после закрытия предыдущего окна.");
        if (child.ExitCode == 3)
          throw new InvalidOperationException("В LM Studio не найдена локальная Qwen. Загрузите Qwen, включите локальный сервер на порту 1234 или 1235 и снова откройте DCH Goose.");
        if (child.ExitCode != 0)
          throw new InvalidOperationException("Goose не запустился. Проверьте, что ZIP полностью распакован и вы запускаете его из новой папки.");
      }
    } catch (Exception error) {
      MessageBox.Show(error.Message, "DCH Goose", MessageBoxButtons.OK, MessageBoxIcon.Information);
    }
  }
}
