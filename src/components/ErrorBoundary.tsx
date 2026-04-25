import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error:', error, errorInfo);
    if (window.Android && window.Android.showToast) {
       window.Android.showToast("خطأ: " + error.message);
    }
  }

  public render() {
    if (this.state.hasError) {
      let errorMessage = 'حدث خطأ غير متوقع. يرجى إعادة تحميل الصفحة.';
      
      try {
        if (this.state.error?.message) {
          const firestoreError = JSON.parse(this.state.error.message);
          if (firestoreError.error) {
            errorMessage = `خطأ في قاعدة البيانات: ${firestoreError.error}`;
          }
        }
      } catch (e) {
        // Not a JSON error message
      }

      return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center" dir="rtl">
          <div className="bg-slate-900 border border-slate-800 p-8 rounded-[2rem] max-w-md shadow-2xl error-card">
            <div className="w-20 h-20 bg-rose-500/10 rounded-full flex items-center justify-center mx-auto mb-6">
              <span className="text-4xl">⚠️</span>
            </div>
            <h1 className="text-xl font-bold text-white mb-4">عذراً، حدث خطأ ما</h1>
            <p className="text-slate-400 mb-8 leading-relaxed text-sm">
              {errorMessage}
            </p>
            {this.state.error && (
              <div className="mt-4 p-4 bg-slate-950 rounded-xl text-left overflow-auto max-h-32 text-xs text-rose-400 font-mono" dir="ltr">
                {this.state.error.toString()}
                <br/>
                {this.state.error.stack}
              </div>
            )}
            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 bg-brand-500 text-slate-900 rounded-2xl font-bold hover:bg-brand-400 transition-all shadow-lg shadow-brand-500/20 text-sm"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
