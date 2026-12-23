export function FeedbackBanner({ feedback, onDismiss }) {
  if (!feedback) return null;

  return (
    <div className={`feedback ${feedback.type || 'success'}`} role="status">
      <span>{feedback.text}</span>
      {onDismiss && (
        <button
          type="button"
          className="btn secondary"
          onClick={onDismiss}
          style={{ minHeight: '28px', padding: '4px 10px' }}
        >
          ×
        </button>
      )}
    </div>
  );
}
