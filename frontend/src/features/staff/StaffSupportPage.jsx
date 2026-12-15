import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { staffService } from "../../api";
import Spinner from "../../components/ui/Spinner";

const formatStatus = (status) => {
  if (!status) return "";
  return status
    .replace("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const StaffSupportPage = () => {
  const {
    data: tickets,
    status,
    error,
    request: fetchAllTickets,
  } = useApi(staffService.getAllSupportTickets, { defaultData: [] });

  useEffect(() => {
    fetchAllTickets();
  }, [fetchAllTickets]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <h1 className="text-3xl font-bold mb-8">Manage Support Tickets</h1>

      {status === "loading" && (
        <div className="flex justify-center">
          <Spinner />
        </div>
      )}

      {status === "failed" && (
        <p className="text-red-500">
          Error: {error?.message || "Failed to load tickets."}
        </p>
      )}

      {status === "succeeded" && (
        <>
          {tickets.length === 0 ? (
            <p className="text-gray-700 bg-white p-6 rounded-lg shadow-md">
              There are no support tickets.
            </p>
          ) : (
            <div className="space-y-4">
              {tickets.map((ticket) => (
                <Link
                  key={ticket.id}
                  to={`/staff/support/ticket/${ticket.id}`}
                  className="block border border-gray-200 p-4 rounded-md hover:bg-gray-50 transition-colors bg-white shadow-sm"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-lg text-gray-800">
                        {ticket.subject}
                      </h3>
                      <p className="text-sm text-gray-600">
                        Ticket #{ticket.id} &bull; Customer:{" "}
                        <span className="font-medium">
                          {ticket.customer_name}
                        </span>{" "}
                        &bull; Created on{" "}
                        {new Date(ticket.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`px-2 py-1 text-xs font-semibold rounded-full ${
                        {
                          open: "bg-green-100 text-green-800",
                          "in progress": "bg-yellow-100 text-yellow-800",
                          closed: "bg-gray-100 text-gray-800",
                        }[ticket.status.toLowerCase()] ||
                        "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {formatStatus(ticket.status)}
                    </span>
                  </div>
                  <div className="mt-3">
                    {ticket.staff_replied ? (
                      <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                        Staff responded
                      </span>
                    ) : (
                      <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-amber-100 text-amber-800">
                        Needs staff response
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-gray-700 truncate">
                    {ticket.message}
                  </p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default StaffSupportPage;
