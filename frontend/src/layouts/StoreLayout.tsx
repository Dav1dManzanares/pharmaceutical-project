import { Outlet } from 'react-router-dom';
import { Footer } from '../components/Footer';
import { Navbar } from '../components/Navbar';

export const StoreLayout = () => {
  return (
    <div className="wrap">
      <Navbar />
      <main style={{ minHeight: '60vh', paddingTop: 18 }}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};
