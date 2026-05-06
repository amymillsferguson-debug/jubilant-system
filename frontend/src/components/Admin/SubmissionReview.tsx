import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { CEUSubmission } from '../../types';
import './Admin.css';

const SubmissionReview: React.FC = () => {
  const [submissions, setSubmissions] = useState<CEUSubmission[]>([]);
  const [selectedSubmission, setSelectedSubmission] = useState<CEUSubmission | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  useEffect(() => {
    fetchPendingSubmissions();
  }, []);

  const fetchPendingSubmissions = async () => {
    try {
      setIsLoading(true);
      const response = await api.get('/admin/submissions/pending');
      setSubmissions(response.data.data);
    } catch (err) {
      setError('Failed to fetch submissions');
    } finally {
      setIsLoading(false);
    }
  };

  const handleApprove = async (submissionId: number) => {
    try {
      await api.post(`/admin/submissions/${submissionId}/approve`, {});
      setSubmissions(submissions.filter((s) => s.id !== submissionId));
      setSelectedSubmission(null);
      alert('Submission approved successfully');
    } catch (err) {
      alert('Failed to approve submission');
    }
  };

  const handleReject = async (submissionId: number) => {
    if (!rejectionReason) {
      alert('Please provide a rejection reason');
      return;
    }

    try {
      await api.post(`/admin/submissions/${submissionId}/reject`, {
        reason: rejectionReason
      });
      setSubmissions(submissions.filter((s) => s.id !== submissionId));
      setSelectedSubmission(null);
      setRejectionReason('');
      alert('Submission rejected successfully');
    } catch (err) {
      alert('Failed to reject submission');
    }
  };

  if (isLoading) {
    return <div className="admin-container">Loading submissions...</div>;
  }

  return (
    <div className="admin-container">
      <h1>Submission Review</h1>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="review-layout">
        <div className="submissions-list">
          <h2>Pending Submissions ({submissions.length})</h2>
          {submissions.length === 0 ? (
            <p className="empty-message">No pending submissions</p>
          ) : (
            submissions.map((submission) => (
              <div
                key={submission.id}
                className={`submission-item ${
                  selectedSubmission?.id === submission.id ? 'selected' : ''
                }`}
                onClick={() => setSelectedSubmission(submission)}
              >
                <div className="submission-header">
                  <strong>{submission.provider}</strong>
                  <span className="ceu-hours">{submission.ceuHours} CEUs</span>
                </div>
                <p className="submission-date">
                  {new Date(submission.dateEarned).toLocaleDateString()}
                </p>
              </div>
            ))
          )}
        </div>

        {selectedSubmission && (
          <div className="submission-details">
            <h2>Review Submission</h2>

            <div className="detail-section">
              <label>Provider:</label>
              <p>{selectedSubmission.provider}</p>
            </div>

            <div className="detail-section">
              <label>CEU Hours:</label>
              <p>{selectedSubmission.ceuHours}</p>
            </div>

            <div className="detail-section">
              <label>Date Earned:</label>
              <p>
                {new Date(selectedSubmission.dateEarned).toLocaleDateString()}
              </p>
            </div>

            {selectedSubmission.description && (
              <div className="detail-section">
                <label>Description:</label>
                <p>{selectedSubmission.description}</p>
              </div>
            )}

            {selectedSubmission.documentation && selectedSubmission.documentation.length > 0 && (
              <div className="detail-section">
                <label>Documentation:</label>
                <div className="documentation-list">
                  {selectedSubmission.documentation.map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="doc-link"
                    >
                      📄 {doc.fileName}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <div className="action-section">
              <button
                className="btn btn-success"
                onClick={() => handleApprove(selectedSubmission.id)}
              >
                Approve
              </button>

              <div className="reject-section">
                <textarea
                  placeholder="Reason for rejection (required)"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                />
                <button
                  className="btn btn-danger"
                  onClick={() => handleReject(selectedSubmission.id)}
                >
                  Reject
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubmissionReview;
