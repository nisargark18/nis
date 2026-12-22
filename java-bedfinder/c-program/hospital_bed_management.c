/*
 * BedFinder - Hospital Bed Management Module in C
 * File: c-program/hospital_bed_management.c
 *
 * Compile:
 *   gcc -Wall -Wextra -std=c11 hospital_bed_management.c -o hospital_bed_management
 *
 * Run interactively:
 *   ./hospital_bed_management
 *
 * Run non-interactively (example for Java ProcessBuilder integration):
 *   ./hospital_bed_management --city Bengaluru
 *   ./hospital_bed_management --id 201
 *   ./hospital_bed_management --sort
 *   ./hospital_bed_management --categories
 *
 * NOTE: All hospital records seeded here are DEMONSTRATION data only.
 *       C code runs on the server as a compiled executable (or via JNI),
 *       never directly inside the browser HTML page.
 */

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_HOSPITALS 50
#define MAX_NAME_LEN  80
#define MAX_CITY_LEN  40
#define MAX_ADDR_LEN  120
#define MAX_PHONE_LEN 24

typedef struct {
    int available;
    int total;
} BedCategory;

typedef struct {
    int id;
    char name[MAX_NAME_LEN];
    char city[MAX_CITY_LEN];
    char address[MAX_ADDR_LEN];
    char phone[MAX_PHONE_LEN];
    BedCategory general;
    BedCategory icu;
    BedCategory emergency;
} Hospital;

static int totalAvailableBeds(const Hospital *h) {
    return h->general.available + h->icu.available + h->emergency.available;
}

static int totalCapacityBeds(const Hospital *h) {
    return h->general.total + h->icu.total + h->emergency.total;
}

static int equalsIgnoreCase(const char *a, const char *b) {
    while (*a && *b) {
        if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) {
            return 0;
        }
        a++;
        b++;
    }
    return (*a == '\0' && *b == '\0');
}

static void trimNewline(char *str) {
    size_t len = strlen(str);
    while (len > 0 && (str[len - 1] == '\n' || str[len - 1] == '\r')) {
        str[len - 1] = '\0';
        len--;
    }
}

static int readLine(const char *prompt, char *buffer, size_t size) {
    printf("%s", prompt);
    if (!fgets(buffer, (int)size, stdin)) {
        return 0;
    }
    trimNewline(buffer);
    return 1;
}

static int readValidInt(const char *prompt, int minVal, int maxVal, int *outVal) {
    char line[64];
    char *endPtr = NULL;
    if (!readLine(prompt, line, sizeof(line))) {
        return 0;
    }
    if (line[0] == '\0') {
        return 0;
    }
    long val = strtol(line, &endPtr, 10);
    if (endPtr == line || *endPtr != '\0' || val < minVal || val > maxVal) {
        printf("  [Validation Error] Enter a whole number between %d and %d.\n", minVal, maxVal);
        return 0;
    }
    *outVal = (int)val;
    return 1;
}

static int isValidText(const char *str, size_t minLen) {
    size_t len = strlen(str);
    return len >= minLen;
}

static void printHospital(const Hospital *h) {
    printf("----------------------------------------------------------------\n");
    printf("ID        : %d\n", h->id);
    printf("Hospital  : %s\n", h->name);
    printf("City      : %s\n", h->city);
    printf("Address   : %s\n", h->address);
    printf("Contact   : %s (demo)\n", h->phone);
    printf("General   : %d / %d available\n", h->general.available, h->general.total);
    printf("ICU       : %d / %d available\n", h->icu.available, h->icu.total);
    printf("Emergency : %d / %d available\n", h->emergency.available, h->emergency.total);
    printf("Total Open: %d / %d beds\n", totalAvailableBeds(h), totalCapacityBeds(h));
}

static void seedDemonstrationHospitals(Hospital list[], int *count) {
    Hospital samples[] = {
        {101, "Victoria City Medical Centre", "Bengaluru", "Fort Road, KR Market, Bengaluru 560002", "080-5550-1001", {24, 80}, {5, 18}, {6, 16}},
        {102, "Indiranagar Multi-Specialty Hospital", "Bengaluru", "100 Feet Road, Indiranagar, Bengaluru 560038", "080-5550-1024", {14, 55}, {2, 14}, {4, 10}},
        {103, "Shivajinagar Teaching Hospital", "Bengaluru", "Lady Curzon Road, Bengaluru 560001", "080-5550-1095", {31, 96}, {6, 20}, {7, 18}},
        {201, "Tumakuru District General Hospital", "Tumakuru", "B.H. Road, Town Hall Circle, Tumakuru 572101", "0816-555-2001", {22, 70}, {4, 14}, {6, 14}},
        {202, "Siddaganga Medical & Research Centre", "Tumakuru", "Old NH-4 Road, Batawadi, Tumakuru 572103", "0816-555-2019", {18, 64}, {3, 12}, {4, 10}},
        {301, "KR Heritage General Hospital", "Mysuru", "Irwin Road, Mysuru 570001", "0821-555-3004", {26, 75}, {5, 15}, {4, 12}},
        {302, "Bannimantap Teaching Medical Centre", "Mysuru", "MG Road, Mysuru 570004", "0821-555-3028", {17, 58}, {3, 14}, {5, 12}}
    };
    int n = (int)(sizeof(samples) / sizeof(samples[0]));
    for (int i = 0; i < n && *count < MAX_HOSPITALS; i++) {
        list[*count] = samples[i];
        (*count)++;
    }
}

static void displayAllHospitals(const Hospital list[], int count) {
    printf("\n=== BedFinder Hospital Records (%d) [DEMO DATA] ===\n", count);
    if (count == 0) {
        printf("No hospital records found.\n");
        return;
    }
    for (int i = 0; i < count; i++) {
        printHospital(&list[i]);
    }
    printf("----------------------------------------------------------------\n");
}

static void displayBedCategories(const Hospital list[], int count) {
    int genA = 0, genT = 0, icuA = 0, icuT = 0, emA = 0, emT = 0;
    for (int i = 0; i < count; i++) {
        genA += list[i].general.available;
        genT += list[i].general.total;
        icuA += list[i].icu.available;
        icuT += list[i].icu.total;
        emA  += list[i].emergency.available;
        emT  += list[i].emergency.total;
    }
    printf("\n=== Bed Categories Summary [DEMO DATA] ===\n");
    printf("1. General Beds   : %d / %d available\n", genA, genT);
    printf("2. ICU Beds       : %d / %d available\n", icuA, icuT);
    printf("3. Emergency Beds : %d / %d available\n", emA, emT);
    printf("Total Available   : %d / %d beds\n", genA + icuA + emA, genT + icuT + emT);
}

static int searchByIdIndex(const Hospital list[], int count, int targetId) {
    for (int i = 0; i < count; i++) {
        if (list[i].id == targetId) {
            return i;
        }
    }
    return -1;
}

static void searchByCity(const Hospital list[], int count, const char *city) {
    const char *canonical = city;
    if (equalsIgnoreCase(city, "Bangalore")) canonical = "Bengaluru";
    else if (equalsIgnoreCase(city, "Tumkur")) canonical = "Tumakuru";
    else if (equalsIgnoreCase(city, "Mysore")) canonical = "Mysuru";

    int found = 0;
    printf("\n=== Search Results for City: %s [DEMO DATA] ===\n", canonical);
    for (int i = 0; i < count; i++) {
        if (equalsIgnoreCase(list[i].city, canonical)) {
            printHospital(&list[i]);
            found++;
        }
    }
    if (found == 0) {
        printf("No hospitals found in \"%s\".\n", city);
    } else {
        printf("----------------------------------------------------------------\n");
        printf("Total matching hospitals: %d\n", found);
    }
}

static void searchById(const Hospital list[], int count, int targetId) {
    int idx = searchByIdIndex(list, count, targetId);
    if (idx < 0) {
        printf("\nNo hospital found with ID %d.\n", targetId);
        return;
    }
    printf("\n=== Hospital Found (ID %d) [DEMO DATA] ===\n", targetId);
    printHospital(&list[idx]);
    printf("----------------------------------------------------------------\n");
}

static void sortByAvailableBeds(Hospital list[], int count) {
    for (int i = 0; i < count - 1; i++) {
        int maxIdx = i;
        for (int j = i + 1; j < count; j++) {
            if (totalAvailableBeds(&list[j]) > totalAvailableBeds(&list[maxIdx])) {
                maxIdx = j;
            }
        }
        if (maxIdx != i) {
            Hospital temp = list[i];
            list[i] = list[maxIdx];
            list[maxIdx] = temp;
        }
    }
    printf("\nHospitals sorted by total available beds (highest first).\n");
}

static void addHospital(Hospital list[], int *count) {
    if (*count >= MAX_HOSPITALS) {
        printf("Maximum hospital capacity (%d) reached.\n", MAX_HOSPITALS);
        return;
    }

    Hospital h;
    memset(&h, 0, sizeof(h));

    if (!readValidInt("Enter Hospital ID (1-9999): ", 1, 9999, &h.id)) return;
    if (searchByIdIndex(list, *count, h.id) >= 0) {
        printf("  [Validation Error] Hospital ID %d already exists.\n", h.id);
        return;
    }
    if (!readLine("Enter Hospital Name: ", h.name, sizeof(h.name)) || !isValidText(h.name, 3)) {
        printf("  [Validation Error] Hospital name must be at least 3 characters.\n");
        return;
    }
    if (!readLine("Enter City: ", h.city, sizeof(h.city)) || !isValidText(h.city, 2)) {
        printf("  [Validation Error] City must be at least 2 characters.\n");
        return;
    }
    if (!readLine("Enter Address: ", h.address, sizeof(h.address)) || !isValidText(h.address, 5)) {
        printf("  [Validation Error] Address must be at least 5 characters.\n");
        return;
    }
    if (!readLine("Enter Contact Phone: ", h.phone, sizeof(h.phone)) || !isValidText(h.phone, 6)) {
        printf("  [Validation Error] Phone must be at least 6 characters.\n");
        return;
    }

    if (!readValidInt("General Total Beds: ", 0, 2000, &h.general.total)) return;
    if (!readValidInt("General Available Beds: ", 0, h.general.total, &h.general.available)) return;
    if (!readValidInt("ICU Total Beds: ", 0, 500, &h.icu.total)) return;
    if (!readValidInt("ICU Available Beds: ", 0, h.icu.total, &h.icu.available)) return;
    if (!readValidInt("Emergency Total Beds: ", 0, 500, &h.emergency.total)) return;
    if (!readValidInt("Emergency Available Beds: ", 0, h.emergency.total, &h.emergency.available)) return;

    list[*count] = h;
    (*count)++;
    printf("Added hospital \"%s\" (ID %d) successfully.\n", h.name, h.id);
}

static void updateBedAvailability(Hospital list[], int count) {
    int targetId = 0;
    if (!readValidInt("Enter Hospital ID to update: ", 1, 9999, &targetId)) return;
    int idx = searchByIdIndex(list, count, targetId);
    if (idx < 0) {
        printf("No hospital found with ID %d.\n", targetId);
        return;
    }

    Hospital *h = &list[idx];
    printf("Updating beds for: %s (%s)\n", h->name, h->city);

    int gA = 0, iA = 0, eA = 0;
    if (!readValidInt("New General Available Beds: ", 0, h->general.total, &gA)) return;
    if (!readValidInt("New ICU Available Beds: ", 0, h->icu.total, &iA)) return;
    if (!readValidInt("New Emergency Available Beds: ", 0, h->emergency.total, &eA)) return;

    h->general.available = gA;
    h->icu.available = iA;
    h->emergency.available = eA;

    printf("Bed availability updated. Total open beds: %d / %d.\n",
           totalAvailableBeds(h), totalCapacityBeds(h));
}

int main(int argc, char *argv[]) {
    Hospital hospitals[MAX_HOSPITALS];
    int count = 0;
    seedDemonstrationHospitals(hospitals, &count);

    /* Non-interactive CLI mode so Java backend can invoke this binary via ProcessBuilder */
    if (argc >= 2) {
        if (strcmp(argv[1], "--city") == 0 && argc >= 3) {
            searchByCity(hospitals, count, argv[2]);
            return 0;
        }
        if (strcmp(argv[1], "--id") == 0 && argc >= 3) {
            int id = atoi(argv[2]);
            if (id <= 0) {
                fprintf(stderr, "Invalid hospital ID: %s\n", argv[2]);
                return 1;
            }
            searchById(hospitals, count, id);
            return 0;
        }
        if (strcmp(argv[1], "--sort") == 0) {
            sortByAvailableBeds(hospitals, count);
            displayAllHospitals(hospitals, count);
            return 0;
        }
        if (strcmp(argv[1], "--categories") == 0) {
            displayBedCategories(hospitals, count);
            return 0;
        }
        fprintf(stderr, "Usage: %s [--city <name> | --id <num> | --sort | --categories]\n", argv[0]);
        return 1;
    }

    /* Interactive console mode */
    int choice = -1;
    char cityQuery[MAX_CITY_LEN];
    int idQuery = 0;

    printf("============================================================\n");
    printf("   BedFinder - Hospital Bed Management System (C Module)\n");
    printf("   NOTE: Sample records are DEMONSTRATION data only.\n");
    printf("============================================================\n");

    while (choice != 0) {
        printf("\nMenu:\n");
        printf("  1. Display all hospitals\n");
        printf("  2. Add new hospital\n");
        printf("  3. Search hospital by city\n");
        printf("  4. Search hospital by ID\n");
        printf("  5. Sort hospitals by available beds\n");
        printf("  6. Update bed availability\n");
        printf("  7. Display bed categories summary\n");
        printf("  0. Exit\n");

        if (!readValidInt("Choose option (0-7): ", 0, 7, &choice)) {
            continue;
        }

        switch (choice) {
            case 1:
                displayAllHospitals(hospitals, count);
                break;
            case 2:
                addHospital(hospitals, &count);
                break;
            case 3:
                if (readLine("Enter city name: ", cityQuery, sizeof(cityQuery)) && isValidText(cityQuery, 2)) {
                    searchByCity(hospitals, count, cityQuery);
                } else {
                    printf("  [Validation Error] Enter at least 2 characters.\n");
                }
                break;
            case 4:
                if (readValidInt("Enter Hospital ID: ", 1, 9999, &idQuery)) {
                    searchById(hospitals, count, idQuery);
                }
                break;
            case 5:
                sortByAvailableBeds(hospitals, count);
                displayAllHospitals(hospitals, count);
                break;
            case 6:
                updateBedAvailability(hospitals, count);
                break;
            case 7:
                displayBedCategories(hospitals, count);
                break;
            case 0:
                printf("Exiting BedFinder C module.\n");
                break;
        }
    }

    return 0;
}
