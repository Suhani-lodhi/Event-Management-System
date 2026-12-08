import { DataGrid } from "@mui/x-data-grid";
import Paper from "@mui/material/Paper";
import { useNavigate } from "react-router-dom";

const columns = [
  { field: "startDateTime", headerName: "Start-date", width: 180, type: "dateTime",
    valueGetter: (value) => (value ? new Date(value) : null),
    valueFormatter: (value) =>
      value
        ? value.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "",
  },
   {
    field: "endDateTime",
    headerName: "End-Date",
    width: 180,
    type: "dateTime",
    valueGetter: (value) => (value ? new Date(value) : null),
    valueFormatter: (value) =>
      value
        ? value.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "",
  },
  {
    field: "regStartdateTime",
    headerName: "Registration-Start-Date",
    width: 180,
    type: "dateTime",
    valueGetter: (value) => (value ? new Date(value) : null),
    valueFormatter: (value) =>
      value
        ? value.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "",
  },
//    {
//     field: "regEndDateTime",
//     headerName: "Registration-End-Date",
//     width: 180,
//     type: "dateTime",
//     valueGetter: (value) => (value ? new Date(value) : null),
//     valueFormatter: (value) =>
//       value
//         ? value.toLocaleString("en-IN", {
//             day: "2-digit",
//             month: "short",
//             year: "numeric",
//             hour: "2-digit",
//             minute: "2-digit",
//           })
//         : "",
//   },
{
  field: "venueName",
  headerName: "Venue",
  type: "string",
  width: 170,
  valueGetter: (value, row) => row.subVenue?.venue?.venueName ?? "",
},
{
  field: "subVenueName",
  headerName: "Sub-Venue",
  type: "string",
  width: 170,
  valueGetter: (value, row) => row.subVenue?.subVenueName?? "",
},

  {
    field: "registrationStatus",
    headerName: "Registration-Status",
    type: "string",
    width: 170,
  },
  {
    field: "status",
    headerName: "Status",
    type: "string",
    width: 110
  },

];

const paginationModel = { page: 0, pageSize: 5 };

export default function SessionTable({ sessions }) {
    const navigate = useNavigate();
    console.log(sessions);
  return (
    <Paper sx={{ height: 400, width: "100%" }}>
      <DataGrid
        rows={sessions}
        columns={columns}
        getRowId={(row) => row.id}
        initialState={{ pagination: { paginationModel } }}
        // onRowClick={(params) =>   window.open(`/organizer/attendance/${params.row.bookingId}`, "_blank")}
        pageSizeOptions={[5, 10]}
        // checkboxSelection
        sx={{ border: 0, cursor: "pointer" }}
      />
    </Paper>
  );
}