import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAppSelector, useAppDispatch } from "../../store/hooks";
import { supportService, staffService } from "../../api";
import Spinner from "../../components/ui/Spinner";
import Button from "../../components/ui/Button";
import toast from "react-hot-toast";
import { useApi } from "../../hooks/useApi";
import { formatStatus } from "../../utils/formatters";

const TicketDetailPage = () => {
  const { ticketId } = useParams();
  const { user } = useAppSelector((state) => state.auth); // Keep user for reply author check
  const isStaff = useAppSelector(
    (state) =>
      state.auth.user?.role === "staff" || state.auth.user?.role === "admin"
  );

  const [ticket, setTicket] = useState(null);
  const [replies, setReplies] = useState([]);
  const [newMessage, setNewMessage] = useState("");

  const {
    data: ticketData,
    status,
    error,
    request: fetchTicketDetails,
  } = useApi(supportService.getTicketById);

  // Use the correct service for submitting a reply based on user role
  const replyService = isStaff
    ? staffService.replyToTicket
    : supportService.addTicketReply;
  const { isLoading: isSubmitting, request: submitReply } =
    useApi(replyService);

  const { isLoading: isUpdatingStatus, request: updateStatus } = useApi(
    supportService.updateTicketStatus
  );

  const { isLoading: isUpdatingStatusByStaff, request: updateStatusByStaff } =
    useApi(staffService.updateTicketStatus);

  useEffect(() => {
    fetchTicketDetails(ticketId);
  }, [ticketId, fetchTicketDetails]);

  useEffect(() => {
    if (ticketData) {
      setTicket(ticketData.ticket);
      setReplies(ticketData.replies);
    }
  }, [ticketData]);

  const handleReplySubmit = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) {
      toast.error("Reply message cannot be empty.");
      return;
    }
    try {
      const newReply = await submitReply(ticketId, { message: newMessage });
      const replyWithRole = {
        ...newReply,
        author_role: isStaff ? "staff" : "customer",
      };
      setReplies([...replies, replyWithRole]);
      setNewMessage("");
      toast.success("Reply sent successfully!");
      if (isStaff) {
        setTicket((current) =>
          current ? { ...current, status: "in_progress" } : current
        );
      }
      // If ticket was closed, user reply should re-open it.
      if (ticket.status === "closed") {
        fetchTicketDetails(ticketId); // Re-fetch to get updated status from backend
      }
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to send reply.");
    }
  };

  if (status === "loading") {
    return (
      <div className="flex justify-center items-center h-64">
        <Spinner />
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="text-center p-8">
        <p className="text-red-500">
          {error?.message || "Failed to load ticket."}
        </p>
        <Link to="/support" className="text-indigo-600 hover:underline mt-4">
          &larr; Back to Support
        </Link>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="text-center p-8">
        <p>Ticket not found.</p>
        <Link to="/support" className="text-indigo-600 hover:underline mt-4">
          &larr; Back to Support
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link
        to={isStaff ? "/staff/support" : "/support"}
        className="text-indigo-600 hover:underline mb-4 block"
      >
        &larr; Back to All Tickets
      </Link>

      <div className="bg-white p-6 rounded-lg shadow-md">
        <div className="flex flex-col sm:flex-row justify-between items-start mb-4 gap-4">
          <h1 className="text-3xl font-bold">{ticket.subject}</h1>
          <span
            className={`px-3 py-1 text-sm font-semibold rounded-full whitespace-nowrap ${
              {
                open: "bg-green-100 text-green-800",
                in_progress: "bg-yellow-100 text-yellow-800",
                closed: "bg-gray-100 text-gray-800",
              }[ticket.status] || "bg-gray-100 text-gray-800"
            }`}
          >
            {formatStatus(ticket.status)}
          </span>
        </div>

        <div className="mb-4">
          {replies.some(
            (reply) =>
              reply.author_role === "staff" || reply.author_role === "admin"
          ) ? (
            <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
              Staff replied
            </span>
          ) : (
            <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
              Awaiting staff response
            </span>
          )}
        </div>

        {/* Status update UI for Staff */}
        {isStaff && (
          <div className="flex items-center justify-end gap-2 mb-4 p-3 bg-gray-50 rounded-md border">
            <p className="text-sm font-medium text-gray-600">Set Status:</p>
            {["open", "in_progress", "closed"].map((statusOption) => (
              <Button
                key={statusOption}
                variant={
                  ticket.status === statusOption ? "primary" : "secondary"
                }
                size="sm"
                onClick={async () => {
                  try {
                    const updated = await updateStatusByStaff(ticketId, {
                      status: statusOption,
                    });
                    setTicket(updated);
                    toast.success(`Ticket status set to "${statusOption}"`);
                  } catch (err) {
                    toast.error(
                      err.response?.data?.message || "Failed to update status."
                    );
                  }
                }}
                disabled={
                  isUpdatingStatusByStaff || ticket.status === statusOption
                }
              >
                {formatStatus(statusOption)}
              </Button>
            ))}
          </div>
        )}

        {/* Close ticket button for the user who created it */}
        {!isStaff && ticket.status !== "closed" && (
          <div className="flex justify-end mb-4">
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  const updated = await updateStatus(ticketId, {
                    status: "closed",
                  });
                  setTicket(updated);
                  toast.success("Ticket has been closed.");
                } catch (err) {
                  toast.error(
                    err.response?.data?.message || "Failed to close ticket."
                  );
                }
              }}
              disabled={isUpdatingStatus}
            >
              {isUpdatingStatus ? (
                <div className="flex items-center gap-2">
                  <Spinner size={4} className="text-white" />
                  <span>Closing...</span>
                </div>
              ) : (
                "Close Ticket"
              )}
            </Button>
          </div>
        )}

        <p className="text-sm text-gray-500 mb-6">
          Ticket #{ticket.id} &bull; Created on{" "}
          {new Date(ticket.created_at).toLocaleString()}
        </p>

        {/* Message Thread */}
        <div className="space-y-6">
          {replies.map((reply) => (
            <div
              key={reply.id}
              className={`p-4 rounded-lg ${
                reply.user_id === user.id
                  ? "bg-indigo-50 ml-auto"
                  : "bg-gray-50"
              }`}
              style={{ maxWidth: "85%" }}
            >
              <p className="font-semibold text-gray-800">
                {reply.user_id === user.id
                  ? "You"
                  : `${reply.author_name} (${formatStatus(reply.author_role)})`}
              </p>
              <p className="text-gray-700">{reply.message}</p>
              <p className="text-xs text-gray-400 mt-2 text-right">
                {new Date(reply.created_at).toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        {/* Reply Form */}
        <div className="mt-8 border-t pt-6">
          <h3 className="text-xl font-semibold mb-4">Your Reply</h3>
          <form onSubmit={handleReplySubmit}>
            <textarea
              rows="5"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-indigo-500 focus:border-indigo-500"
              placeholder="Type your message here..."
              required
            ></textarea>
            <Button type="submit" disabled={isSubmitting} className="mt-4">
              {isSubmitting ? (
                <div className="flex items-center gap-2">
                  <Spinner size={4} className="text-white" />
                  <span>Sending...</span>
                </div>
              ) : ticket.status === "closed" ? (
                "Submit & Reopen Ticket"
              ) : (
                "Send Reply"
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default TicketDetailPage;
