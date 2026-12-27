# Optional reproduction of the calendar blocks used for the Danish replay.
path <- tempfile(fileext = ".rda")
download.file("https://raw.githubusercontent.com/cran/evir/master/data/danish.rda", path, mode="wb")
load(path)
x <- read.csv("data/danish.csv")$dat
dates <- attr(danish,"times")
stopifnot(length(dates)==2167L, !is.unsorted(dates), max(abs(as.numeric(danish)-x))<1e-10)
years <- table(format(dates,"%Y",tz="Europe/Copenhagen"))
stopifnot(all(as.integer(years)==c(166,170,181,153,163,207,238,226,210,235,218)))
print(years)
