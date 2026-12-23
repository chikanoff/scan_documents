import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Button, Drawer, Switch, Tooltip } from "antd";
import {
  CheckCircleOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  LogoutOutlined,
  MenuOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import { useThemeMode } from "./theme";
import { useAuth } from "../shared/auth";
import { api } from "../shared/api/client";

function useReviewCount() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      api
        .listDocuments()
        .then((docs) => {
          if (alive) {
            setCount(docs.filter((doc) => doc.status === "needs_review").length);
          }
        })
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, 10000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);
  return count;
}

function SidebarBody({
  onNavigate,
  reviewCount,
}: {
  onNavigate?: () => void;
  reviewCount: number;
}) {
  const { mode, toggle } = useThemeMode();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const initial = (user?.username ?? "?").slice(0, 1);

  const onLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `nav__item${isActive ? " is-active" : ""}`;

  return (
    <>
      <Link to="/" className="brand" onClick={onNavigate}>
        <span className="brand__mark">
          <FileTextOutlined />
        </span>
        <span className="brand__text">
          <span className="brand__title">Оцифровка документов</span>
          <span className="brand__sub"></span>
        </span>
      </Link>

      <nav className="nav">
        <div className="nav__label">Рабочее пространство</div>
        <NavLink to="/" end className={navClass} onClick={onNavigate}>
          <FolderOpenOutlined />
          <span>Документы</span>
        </NavLink>
        <NavLink to="/review" className={navClass} onClick={onNavigate}>
          <CheckCircleOutlined />
          <span>Проверка</span>
          {reviewCount > 0 && <span className="nav__badge">{reviewCount}</span>}
        </NavLink>
        {user?.role === "admin" && (
          <NavLink to="/users" className={navClass} onClick={onNavigate}>
            <TeamOutlined />
            <span>Пользователи</span>
          </NavLink>
        )}
      </nav>

      <div className="sidebar__spacer" />

      <div className="sidebar__footer">
        <div className="theme-toggle">
          <span>{mode === "dark" ? "Тёмная тема" : "Светлая тема"}</span>
          <Switch
            size="small"
            checked={mode === "dark"}
            onChange={toggle}
            aria-label={
              mode === "dark" ? "Включить светлую тему" : "Включить тёмную тему"
            }
          />
        </div>
        <div className="account">
          <span className="account__avatar">{initial}</span>
          <div className="account__body">
            <div className="account__name">{user?.username}</div>
            <div className="account__role">
              {user?.role === "admin" ? "Администратор" : "Пользователь"}
            </div>
          </div>
          <Tooltip title="Выйти">
            <Button
              className="account__logout"
              type="text"
              icon={<LogoutOutlined />}
              onClick={onLogout}
              aria-label="Выйти"
            />
          </Tooltip>
        </div>
      </div>
    </>
  );
}

export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const reviewCount = useReviewCount();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <SidebarBody reviewCount={reviewCount} />
      </aside>

      <div className="app-main">
        <header className="mobile-bar">
          <Link to="/" className="mobile-bar__brand">
            <span className="mobile-bar__mark">
              <FileTextOutlined />
            </span>
            <span className="mobile-bar__title">Оцифровка документов</span>
          </Link>
          <Button
            type="text"
            icon={<MenuOutlined />}
            onClick={() => setDrawerOpen(true)}
            aria-label="Открыть меню"
          />
        </header>

        <main className="page-wrap">
          <Outlet />
        </main>
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="left"
        width={286}
        closable={false}
        styles={{ body: { padding: 16 } }}
      >
        <div className="drawer-nav">
          <SidebarBody
            reviewCount={reviewCount}
            onNavigate={() => setDrawerOpen(false)}
          />
        </div>
      </Drawer>
    </div>
  );
}
