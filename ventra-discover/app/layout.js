import './style.css';

export const metadata = {
  title: 'Ventra Discover | Produktų tyrimai',
  description: 'JAV elektroninės prekybos produktų analizė',
  robots: { index: false, follow: false },
};

export default function Layout({ children }) {
  return <html lang="lt"><body>{children}</body></html>;
}
