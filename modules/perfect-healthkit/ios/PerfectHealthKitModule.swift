// PERFECT read-only HealthKit bridge.
//
// Privacy rules (cycle brief, tech spec 1.2 and 4.1):
// - Reads HKCategoryTypeIdentifier.menstrualFlow only. Never requests write access.
// - Returns samples to JavaScript, which stores them in the encrypted on-device vault.
//   Nothing here talks to the network.
// - HealthKit does not reveal whether read access was denied; callers must treat an empty
//   result as "no data found", never as "denied".
//
// NOT YET COMPILED: this file has not been built with Xcode or run on a device.
// See docs/IMPLEMENTATION/DEVELOPMENT_STATUS.md for the device validation plan.

import ExpoModulesCore
import Foundation
import HealthKit

public class PerfectHealthKitModule: Module {
  private let store = HKHealthStore()

  private var flowType: HKCategoryType? {
    HKObjectType.categoryType(forIdentifier: .menstrualFlow)
  }

  public func definition() -> ModuleDefinition {
    Name("PerfectHealthKit")

    Function("isAvailable") { () -> Bool in
      return HKHealthStore.isHealthDataAvailable() && self.flowType != nil
    }

    AsyncFunction("requestReadAuthorization") { (promise: Promise) in
      guard HKHealthStore.isHealthDataAvailable(), let type = self.flowType else {
        promise.reject("ERR_HEALTHKIT_UNAVAILABLE", "Health data is not available on this device.")
        return
      }
      self.store.requestAuthorization(toShare: nil, read: [type]) { success, error in
        if let error = error {
          promise.reject("ERR_HEALTHKIT_AUTH", error.localizedDescription)
          return
        }
        // `success` means the prompt completed, not that access was granted.
        promise.resolve(success)
      }
    }

    AsyncFunction("queryMenstrualFlow") { (startISO: String?, promise: Promise) in
      guard let type = self.flowType else {
        promise.reject("ERR_HEALTHKIT_UNAVAILABLE", "Menstrual flow type is unavailable.")
        return
      }
      var predicate: NSPredicate? = nil
      if let startISO = startISO, let start = ISO8601DateFormatter().date(from: startISO) {
        predicate = HKQuery.predicateForSamples(withStart: start, end: nil, options: .strictStartDate)
      }
      let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
      let query = HKSampleQuery(sampleType: type, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, error in
        if let error = error {
          promise.reject("ERR_HEALTHKIT_QUERY", error.localizedDescription)
          return
        }
        let iso = ISO8601DateFormatter()
        let rows: [[String: Any]] = (samples as? [HKCategorySample] ?? []).map { sample in
          let cycleStart = (sample.metadata?[HKMetadataKeyMenstrualCycleStart] as? NSNumber)?.boolValue ?? false
          let timeZone = sample.metadata?[HKMetadataKeyTimeZone] as? String
          return [
            "uuid": sample.uuid.uuidString,
            "startAt": iso.string(from: sample.startDate),
            "endAt": iso.string(from: sample.endDate),
            "value": sample.value,
            "cycleStart": cycleStart,
            "timeZone": timeZone as Any,
            "sourceBundleId": sample.sourceRevision.source.bundleIdentifier,
          ]
        }
        promise.resolve(rows)
      }
      self.store.execute(query)
    }

    // Keeps the encrypted cycle file out of iCloud and computer backups.
    AsyncFunction("excludeFromBackup") { (path: String) -> Bool in
      var url = URL(fileURLWithPath: path)
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try url.setResourceValues(values)
      return true
    }
  }
}
