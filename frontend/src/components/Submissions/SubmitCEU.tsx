import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { CreateSubmissionPayload } from '../../types';
import './SubmitCEU.css';

const SubmitCEU: React.FC = () => {
  const navigate = useNavigate();
  const [formData, setFormData] = useState<CreateSubmissionPayload>({
    ceuHours: 0,
    provider: '',
    dateEarned: new Date().toISOString().split('T')[0],
    description: ''
  });
  const [file, setFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'ceuHours' ? parseFloat(value) : value
    }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      const maxSize = 10 * 1024 * 1024; // 10MB

      if (selectedFile.size > maxSize) {
        setError('File size exceeds 10MB limit');
        return;
      }

      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword'];
      if (!allowedTypes.includes(selectedFile.type)) {
        setError('Invalid file type. Allowed types: PDF, JPG, PNG, DOC');
        return;
      }

      setFile(selectedFile);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Validate form
    if (!formData.provider || !formData.dateEarned || formData.ceuHours <= 0) {
      setError('Please fill in all required fields');
      return;
    }

    if (!file) {
      setError('Please upload supporting documentation');
      return;
    }

    try {
      setIsLoading(true);

      // Create submission
      const submissionRes = await api.post('/submissions', formData);
      const submissionId = submissionRes.data.id;

      // Upload file
      const uploadData = new FormData();
      uploadData.append('document', file);

      await api.post(`/submissions/${submissionId}/upload`, uploadData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      setSuccess(true);
      setTimeout(() => {
        navigate('/dashboard');
      }, 2000);
    } catch (err: any) {
      const errorMessage = err.response?.data?.error || 'Failed to submit CEU';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="submit-ceu-container">
      <div className="submit-ceu-card">
        <h1>Report CEU</h1>
        <p className="subtitle">Submit a new Continuing Education Unit</p>

        {error && <div className="alert alert-error">{error}</div>}
        {success && (
          <div className="alert alert-success">
            CEU submitted successfully! Redirecting...
          </div>
        )}

        <form onSubmit={handleSubmit} className="submit-form">
          <div className="form-group">
            <label htmlFor="ceuHours">
              CEU Hours <span className="required">*</span>
            </label>
            <input
              type="number"
              id="ceuHours"
              name="ceuHours"
              min="0.5"
              step="0.5"
              value={formData.ceuHours}
              onChange={handleInputChange}
              required
              placeholder="Enter CEU hours"
            />
          </div>

          <div className="form-group">
            <label htmlFor="provider">
              Provider Name <span className="required">*</span>
            </label>
            <input
              type="text"
              id="provider"
              name="provider"
              value={formData.provider}
              onChange={handleInputChange}
              required
              placeholder="e.g., State Medical Board, University of XYZ"
            />
          </div>

          <div className="form-group">
            <label htmlFor="dateEarned">
              Date Earned <span className="required">*</span>
            </label>
            <input
              type="date"
              id="dateEarned"
              name="dateEarned"
              value={formData.dateEarned}
              onChange={handleInputChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="description">Description</label>
            <textarea
              id="description"
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              placeholder="Optional: Add any additional details about this CEU"
              rows={4}
            />
          </div>

          <div className="form-group">
            <label htmlFor="document">
              Supporting Documentation <span className="required">*</span>
            </label>
            <div className="file-input-wrapper">
              <input
                type="file"
                id="document"
                onChange={handleFileChange}
                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                required
              />
              <span className="file-name">
                {file ? file.name : 'Choose a file (PDF, Image, or Word)'}
              </span>
            </div>
            <p className="file-hint">
              Accepted formats: PDF, JPG, PNG, DOC • Maximum size: 10MB
            </p>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => navigate('/dashboard')}
              disabled={isLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isLoading}
            >
              {isLoading ? 'Submitting...' : 'Submit CEU'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SubmitCEU;
