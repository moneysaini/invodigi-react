// ===== Footer (every page) =====
// Centred copyright line; the year updates itself
export default function Footer() {
  return (
    <footer className="site-footer">
      Copyright © {new Date().getFullYear()}{" "}
      <a href="https://kiwinext.com/" target="_blank" rel="noopener noreferrer">kiwinext.com</a>
      {" "}- All Rights Reserved.
    </footer>
  );
}
