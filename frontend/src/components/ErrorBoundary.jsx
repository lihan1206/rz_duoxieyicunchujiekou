import React from "react";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error.message || "页面加载出现异常。" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-100 px-6">
          <section className="max-w-md rounded-3xl bg-white p-8 shadow-soft">
            <p className="text-sm font-medium text-brand-600">页面异常保护</p>
            <h1 className="mt-3 text-2xl font-semibold text-slate-900">界面出现了一点问题</h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">{this.state.message}</p>
            <button className="primary-button mt-6" onClick={() => window.location.reload()}>
              重新加载页面
            </button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}
