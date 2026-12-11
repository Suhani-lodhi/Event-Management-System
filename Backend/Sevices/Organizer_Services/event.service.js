import path from "path";
import { StatusCodes } from "http-status-codes";
import { removeUploadedFile, removeFile } from "../../utils/imagehandle.js";
import { ServiceError, handleServiceError } from "../../utils/serviceError.js";
import { getYoutubeId } from "../../utils/youtube.js";


export const assertFound = (value, msg) => {
  if (!value) throw new ServiceError(msg, StatusCodes.NOT_FOUND);
};
export const assertOwner = (event, organizer, msg) => {
  if (!organizer || event.organizerId !== organizer.id) {
    throw new ServiceError(msg, StatusCodes.FORBIDDEN);
  }
};

export const handleError = async (err, file, fallbackMsg) => {
  await removeUploadedFile(file);
  return handleServiceError(err, fallbackMsg);
};


export const validateCreateEvent = ({ category, genre, Title, videoUrl }) => {
  if (!category || !genre || !Title) {
    throw new ServiceError("required info not found", StatusCodes.BAD_REQUEST);
  }
const link = videoUrl?.trim()
  if(link&&!getYoutubeId(link)){
    throw new ServiceError("Please Provide a valid youtube link.", StatusCodes.BAD_REQUEST);
  }
};


export const buildEventData = ({ category, genre, Title, Description, settings, videoUrl },file) => (
  {
  category,
  genre,
  Title: Title.trim(),
  Description: Description.trim() || null,
  settings: JSON.parse(settings),
  imageUrl: file ? `/uploads/${file.filename}` : null,
  videoUrl: videoUrl? normalizeYoutubeUrl(videoUrl) : null
});

export const normalizeYoutubeUrl = (input) => {
  const id = getYoutubeId(input);
  return id ? `https://www.youtube.com/watch?v=${id}` : null;
};


export const buildUpdateData = (
  { category, genre, Title, Description, settings, videoUrl },
  file,
) => ({
  ...(category && { category }),
  ...(genre && { genre }),
  ...(Title && { Title : Title.trim()}),
  ...(Description !== undefined && { Description: Description.trim() }),
  ...(settings !== undefined && {settings: parseSettings(settings)}),
  ...(file && { imageUrl: `/uploads/${file.filename}` }),
  ...(videoUrl && {videoUrl : normalizeYoutubeUrl(videoUrl)})
});

export const parseSettings = (settings) => {
  if(settings === undefined || settings === null){
    return undefined;
  }

  if(typeof settings === "string"){
    return JSON.parse(settings);
  }

  return settings;
}

export const removeOldImage = async (imageUrl) => {
  if (imageUrl) {
    await removeFile(path.join("uploads", path.basename(imageUrl)));
  }
};
