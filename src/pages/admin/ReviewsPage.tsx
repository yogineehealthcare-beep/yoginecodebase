import React, { useState } from 'react';
import {
  CheckCircle,
  Eye,
  EyeOff,
  MessageSquare,
  Pin,
  Search,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Badge,
  Button,
  ConfirmDialog,
  Input,
  Modal,
  Textarea,
} from '../../components/ui';
import {
  useAdminReviews,
  useDeleteReview,
  useUpdateReview,
  useUpdateReviewStatus,
} from '../../hooks';
import type { Review, ReviewStatus } from '../../types';

export const AdminReviewsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedReview, setSelectedReview] = useState<Review | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Review | null>(null);

  const { data: res, isLoading } = useAdminReviews({
    status: activeTab === 'all' ? undefined : (activeTab as ReviewStatus),
    search: search.trim() || undefined,
  });

  const updateStatusMutation = useUpdateReviewStatus();
  const updateReviewMutation = useUpdateReview();
  const deleteMutation = useDeleteReview();

  const reviews = res?.data || [];
  const counts = res?.counts || { all: 0, pending: 0, approved: 0, rejected: 0, hidden: 0 };

  const handleApprove = async (review: Review) => {
    try {
      await updateStatusMutation.mutateAsync({ id: review.id, status: 'approved' });
      toast.success(`Review #${review.id} approved`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to approve review');
    }
  };

  const handleOpenReject = (review: Review) => {
    setSelectedReview(review);
    setRejectReason(review.adminNotes || '');
    setRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!selectedReview) return;
    try {
      await updateStatusMutation.mutateAsync({
        id: selectedReview.id,
        status: 'rejected',
        adminNotes: rejectReason.trim() || 'Moderated by administrator',
      });
      toast.success(`Review #${selectedReview.id} rejected`);
      setRejectModalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to reject review');
    }
  };

  const handleToggleHide = async (review: Review) => {
    const nextStatus: ReviewStatus = review.status === 'hidden' ? 'approved' : 'hidden';
    try {
      await updateStatusMutation.mutateAsync({ id: review.id, status: nextStatus });
      toast.success(`Review #${review.id} set to ${nextStatus}`);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update review status');
    }
  };

  const handleTogglePinned = async (review: Review) => {
    try {
      await updateReviewMutation.mutateAsync({
        id: review.id,
        data: { isPinned: !review.isPinned },
      });
      toast.success(review.isPinned ? 'Review unpinned' : 'Review pinned to top');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update pin state');
    }
  };

  const handleToggleFeatured = async (review: Review) => {
    try {
      await updateReviewMutation.mutateAsync({
        id: review.id,
        data: { isFeatured: !review.isFeatured },
      });
      toast.success(review.isFeatured ? 'Review removed from featured' : 'Review marked as featured');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update featured state');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMutation.mutateAsync(deleteTarget.id);
      toast.success('Review permanently deleted');
      setDeleteTarget(null);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to delete review');
    }
  };

  const tabs = [
    { id: 'all', label: 'All Reviews', count: counts.all },
    { id: 'pending', label: 'Pending Moderation', count: counts.pending, alert: counts.pending > 0 },
    { id: 'approved', label: 'Approved', count: counts.approved },
    { id: 'rejected', label: 'Rejected', count: counts.rejected },
    { id: 'hidden', label: 'Hidden', count: counts.hidden },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Customer Reviews &amp; Moderation</h1>
          <p className="text-sm text-text-secondary">
            Audit, verify, and moderate genuine product reviews. Profanity and abusive language are automatically caught.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-border flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer ${
              activeTab === tab.id
                ? 'border-b-2 border-primary text-primary font-semibold bg-white'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            <span>{tab.label}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-xs ${
                tab.alert
                  ? 'bg-amber-100 text-amber-800 font-bold'
                  : 'bg-muted text-text-secondary'
              }`}
            >
              {tab.count}
            </span>
          </button>
        ))}
      </div>

      {counts.pending > 0 && activeTab !== 'pending' && (
        <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            <strong>{counts.pending}</strong> customer {counts.pending === 1 ? 'review is' : 'reviews are'} awaiting approval before appearing on the public storefront.
          </span>
          <Button size="sm" variant="outline" onClick={() => setActiveTab('pending')}>
            View Pending Queue ({counts.pending})
          </Button>
        </div>
      )}

      {/* Search Bar */}
      <div className="max-w-md">
        <Input
          placeholder="Search by author, title, or review text..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          leftIcon={<Search className="h-4 w-4 text-text-secondary" />}
        />
      </div>

      {/* Reviews List */}
      {isLoading ? (
        <div className="py-12 text-center text-text-secondary">Loading reviews...</div>
      ) : reviews.length === 0 ? (
        <div className="bg-white rounded-xl border border-border p-12 text-center">
          <MessageSquare className="h-10 w-10 text-text-secondary mx-auto mb-3 opacity-40" />
          <h3 className="font-semibold text-text-primary">No reviews found</h3>
          <p className="text-sm text-text-secondary mt-1">
            {activeTab === 'pending'
              ? 'No customer reviews are currently awaiting moderation.'
              : 'There are no reviews matching the current filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-xl border border-border p-5 shadow-sm space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3">
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex text-amber-500">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`h-4 w-4 ${s <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'}`}
                      />
                    ))}
                  </div>
                  <span className="font-semibold text-text-primary">{r.title}</span>
                  <Badge
                    variant={
                      r.status === 'approved'
                        ? 'success'
                        : r.status === 'pending'
                        ? 'warning'
                        : r.status === 'rejected'
                        ? 'error'
                        : 'secondary'
                    }
                  >
                    {r.status.toUpperCase()}
                  </Badge>
                  {r.isPinned && <Badge variant="secondary">PINNED</Badge>}
                  {r.isFeatured && <Badge variant="secondary">FEATURED</Badge>}
                  {(r.isVerifiedPurchase ?? r.isVerifiedBuyer) && (
                    <Badge variant="success">VERIFIED PURCHASE</Badge>
                  )}
                </div>

                <div className="text-xs text-text-secondary">
                  Submitted {new Date(r.createdAt).toLocaleDateString()}
                </div>
              </div>

              <p className="text-sm text-text-primary leading-relaxed">{r.body}</p>

              {/* Media attachments */}
              {r.media && r.media.length > 0 && (
                <div className="flex gap-2 pt-1 overflow-x-auto">
                  {r.media.map((m) => (
                    <div
                      key={m.id}
                      className="h-16 w-16 rounded border border-border overflow-hidden shrink-0 bg-muted flex items-center justify-center text-xs"
                    >
                      {m.mediaType === 'video' ? (
                        <span className="font-mono text-xs">Video</span>
                      ) : (
                        <img src={m.filePath} alt="Review attachment" className="h-full w-full object-cover" />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Footer info & moderation actions */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-border/60 text-xs text-text-secondary">
                <div>
                  <span className="font-medium text-text-primary">{r.displayName}</span>
                  {r.customerEmail && <span className="ml-2">({r.customerEmail})</span>}
                  {r.adminNotes && (
                    <div className="mt-1 text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                      Note: {r.adminNotes}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {r.status !== 'approved' && (
                    <Button
                      size="sm"
                      variant="primary"
                      leftIcon={<CheckCircle className="h-3.5 w-3.5" />}
                      onClick={() => handleApprove(r)}
                    >
                      Approve
                    </Button>
                  )}

                  {r.status !== 'rejected' && (
                    <Button
                      size="sm"
                      variant="outline"
                      leftIcon={<XCircle className="h-3.5 w-3.5 text-rose-600" />}
                      onClick={() => handleOpenReject(r)}
                    >
                      Reject
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={r.status === 'hidden' ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    onClick={() => handleToggleHide(r)}
                  >
                    {r.status === 'hidden' ? 'Unhide' : 'Hide'}
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Pin className={`h-3.5 w-3.5 ${r.isPinned ? 'text-primary fill-primary' : ''}`} />}
                    onClick={() => handleTogglePinned(r)}
                  >
                    {r.isPinned ? 'Unpin' : 'Pin'}
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Star className={`h-3.5 w-3.5 ${r.isFeatured ? 'text-amber-500 fill-amber-500' : ''}`} />}
                    onClick={() => handleToggleFeatured(r)}
                  >
                    {r.isFeatured ? 'Unfeature' : 'Feature'}
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-rose-600 hover:text-rose-700"
                    onClick={() => setDeleteTarget(r)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Reject Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Reject Review"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Provide an administrative note explaining why this review is being rejected.
          </p>
          <Textarea
            label="Administrative Reason / Note"
            placeholder="e.g. Profanity detected, unverified external promotion, spam, etc."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={3}
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => setRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleConfirmReject}>
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete Review"
        message={`Are you sure you want to permanently delete review #${deleteTarget?.id} by ${deleteTarget?.displayName}? This action cannot be undone.`}
        confirmText="Delete"
        isDanger
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
};
