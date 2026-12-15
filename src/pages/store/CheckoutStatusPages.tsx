import React from 'react';
import { Link } from 'react-router-dom';

export const CheckoutSuccessPage: React.FC = () => {
  return (
    <main className="page-shell empty-state">
      <span className="eyebrow">Thank you for choosing YOGINEE</span>
      <h1>
        A new ritual <em>begins.</em>
      </h1>
      <p>Your order is saved in your account. You can track dispatch updates anytime.</p>
      <Link className="primary-button" to="/shop">
        Continue Shopping
      </Link>
    </main>
  );
};

export const CheckoutCancelledPage: React.FC = () => {
  return (
    <main className="page-shell empty-state">
      <h1>
        Take your <em>time.</em>
      </h1>
      <p>Checkout was cancelled before payment completed, and your bag items remain saved.</p>
      <div className="flex flex-wrap gap-3 justify-center">
        <Link className="primary-button" to="/shop">
          Continue Shopping
        </Link>
        <Link className="primary-button" to="/cart">
          Return to your bag
        </Link>
      </div>
    </main>
  );
};
