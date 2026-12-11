import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export default function ThemeToggle() {
  const { darkMode, toggleDarkMode } = useTheme();
  const label = darkMode ? 'Light mode' : 'Dark mode';

  return <button
    className="sidebar-theme-toggle"
    type="button"
    title={label}
    aria-label={`Switch to ${label.toLowerCase()}`}
    aria-pressed={darkMode}
    onClick={toggleDarkMode}
  >
    {darkMode ? <Sun size={17} /> : <Moon size={17} />}
    <span>{label}</span>
  </button>;
}
